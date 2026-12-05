const fs = require('node:fs/promises');
const {createWriteStream} = require('node:fs');
const path = require('node:path');
const {createHash,randomUUID} = require('node:crypto');
const {spawn} = require('node:child_process');
const {Readable,Transform} = require('node:stream');
const {pipeline} = require('node:stream/promises');
const {version,releaseRepository} = require('./package.json');

function versionTuple(value) {
  const result = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value);
  return result?.slice(1).map(Number);
}
function newer(next,current) {
  const x = versionTuple(next), y = versionTuple(current);
  if (!x || !y) return false;
  const i = x.findIndex((part,index) => part !== y[index]);
  return i >= 0 && x[i] > y[i];
}
function releaseBundle(app,platform = process.platform) {
  if (!['darwin','win32'].includes(platform)) return false;
  const paths = platform === 'win32' ? path.win32 : path.posix;
  const executable = app.getPath('exe');
  const target = platform === 'win32' ? paths.dirname(executable) : paths.resolve(executable,'../../..');
  const expected = platform === 'win32' ? 'Onigiri Player' : 'Onigiri Player.app';
  const appPath = paths.join(target,platform === 'win32' ? 'resources' : 'Contents/Resources','app');
  const equal = (a,b) => platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  return paths.basename(target) === expected &&
    (platform !== 'win32' || paths.basename(executable) === 'Onigiri Player.exe') &&
    equal(paths.normalize(app.getAppPath()),paths.normalize(appPath));
}
function releaseAsset(release, {platform = process.platform,arch = process.arch,current = version,allowCurrent = false} = {}) {
  const target = {darwin:'macOS',win32:'Windows'}[platform];
  if (!target || !['arm64','x64'].includes(arch) || release.draft || release.prerelease ||
      !(newer(release.tag_name,current) || (allowCurrent && release.tag_name === 'v'+current))) return null;
  const next = versionTuple(release.tag_name).join('.');
  const filename = `Onigiri-Player-${next}-${target}-${arch}.zip`;
  if (!/^v[\d.]+$/.test(release.tag_name)) return null;
  const url = `https://github.com/${releaseRepository}/releases/download/${release.tag_name}/${filename}`;
  const asset = release.assets?.find(item => item.state === 'uploaded' && item.name === filename && item.browser_download_url === url &&
    /^sha256:[a-f0-9]{64}$/i.test(item.digest) && Number.isSafeInteger(item.size) && item.size > 0 && item.size <= 900*1024*1024);
  if (!asset) return null;
  return {version:next,filename,url,size:asset.size,digest:asset.digest.slice(7).toLowerCase()};
}
async function fetchRelease(mode = 'latest') {
  const endpoint = mode === 'current' ? `tags/v${version}` : 'latest';
  const response = await fetch(`https://api.github.com/repos/${releaseRepository}/releases/${endpoint}`,{
    headers:{Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw Error('GitHub Releases · HTTP '+response.status);
  const release = await response.json();
  if (mode === 'current' && release.tag_name !== 'v'+version) return null;
  return release;
}
async function getRelease(mode = 'latest') {
  const release = await fetchRelease(mode);
  return release ? releaseAsset(release,{allowCurrent:mode === 'current'}) : null;
}
async function downloadUpdate(asset, file, progress) {
  const response = await fetch(asset.url,{signal:AbortSignal.timeout(1000*60*12)});
  const url = new URL(response.url);
  if (!response.ok || url.protocol !== 'https:' || !['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(url.hostname)) {
    throw Error('The release download did not come from GitHub.');
  }
  const hash = createHash('sha256');
  let bytes = 0, last = -1;
  const verifier = new Transform({
    transform(chunk, _encoding, done) {
      bytes += chunk.length;
      if (bytes > asset.size) return done(Error('The downloaded archive is larger than expected.'));
      hash.update(chunk);
      const percent = Math.floor(bytes*100/asset.size);
      if (percent !== last) { last = percent; progress(percent); }
      done(null,chunk);
    }
  });
  await pipeline(Readable.fromWeb(response.body),verifier,createWriteStream(file,{flags:'wx',mode:0o600}));
  if (bytes !== asset.size || hash.digest('hex') !== asset.digest) throw Error('The release archive integrity check failed.');
}
function detached(executable,args,log,directory) {
  return new Promise((resolve,reject) => {
    const child = spawn(executable,args,{detached:true,stdio:['ignore',log,log],windowsHide:true,cwd:path.dirname(directory)});
    child.once('error',reject);
    child.once('spawn',() => { child.unref(); resolve(); });
  });
}
function createUpdater({app,progress}) {
  let asset, downloadableAsset, pending;
  const fallbackReleaseUrl = `https://github.com/${releaseRepository}/releases`;
  return {
    async check(mode = 'latest') {
      if (!releaseBundle(app)) return {available:false,supported:false};
      if (!['latest','current'].includes(mode)) throw Error('Invalid update mode.');
      asset = undefined;
      asset = await getRelease(mode);
      return asset ? {available:true,supported:true,version:asset.version,size:asset.size,reinstall:mode === 'current',
        needsMove:process.platform === 'darwin' && app.getPath('exe').includes('/AppTranslocation/')} :
        {available:false,supported:true,reinstall:mode === 'current'};
    },
    async info(mode = 'latest') {
      if (!['latest','current'].includes(mode)) throw Error('Invalid update mode.');
      const supported = releaseBundle(app);
      const release = await fetchRelease(mode);
      if (!release) {
        return {currentVersion:version,latestVersion:version,available:false,supported,reinstall:mode === 'current',
          releaseUrl:fallbackReleaseUrl,notes:'',publishedAt:''};
      }
      const latestTuple = versionTuple(release.tag_name);
      const latestVersion = latestTuple ? latestTuple.join('.') : version;
      const updateAsset = releaseAsset(release,{allowCurrent:mode === 'current'});
      downloadableAsset = releaseAsset(release,{allowCurrent:true}) || updateAsset || undefined;
      if (supported) asset = updateAsset || undefined;
      const htmlUrl = typeof release.html_url === 'string' && release.html_url.startsWith(fallbackReleaseUrl) ? release.html_url : fallbackReleaseUrl;
      return {
        currentVersion:version,
        latestVersion,
        publishedAt:typeof release.published_at === 'string' ? release.published_at : '',
        releaseUrl:htmlUrl,
        notes:typeof release.body === 'string' ? release.body.slice(0,50000) : '',
        filename:downloadableAsset?.filename || '',
        size:downloadableAsset?.size || 0,
        available:Boolean(updateAsset),
        supported,
        reinstall:mode === 'current',
        needsMove:supported && process.platform === 'darwin' && app.getPath('exe').includes('/AppTranslocation/')
      };
    },
    async saveInstaller(savePath) {
      if (!downloadableAsset) throw Error('Check for an available update first.');
      if (pending) throw Error('An update is already downloading.');
      pending = true;
      const tmp = savePath + '.part-' + randomUUID();
      try {
        await downloadUpdate(downloadableAsset,tmp,progress);
        await fs.rename(tmp,savePath);
        return savePath;
      } catch (error) {
        await fs.rm(tmp,{force:true}).catch(() => {});
        throw error;
      } finally { pending = false; }
    },
    async install(beforeQuit) {
      if (!asset) throw Error('Check for an available update first.');
      if (pending) throw Error('An update is already downloading.');
      pending = true;
      const selected = asset;
      const windows = process.platform === 'win32';
      const exe = app.getPath('exe');
      const target = windows ? path.dirname(exe) : path.resolve(exe,'../../..');
      const expected = windows ? 'Onigiri Player' : 'Onigiri Player.app';
      let directory;
      try {
        if (windows && await fs.stat(path.join(target,'Uninstall.exe')).catch(error => {
          if (error.code !== 'ENOENT') throw error;
          return null;
        })) throw Error('This copy was installed with Windows Setup. Download the new Setup from GitHub Releases and use a separate empty folder.');
        if (!releaseBundle(app) || path.basename(target) !== expected || (windows && path.basename(exe) !== 'Onigiri Player.exe') ||
            (!windows && target.includes('/AppTranslocation/'))) {
          throw Error('Move the extracted Onigiri Player application folder to a writable location and try again.');
        }
        directory = path.join(path.dirname(target),'.onigiri-update-'+randomUUID());
        await fs.mkdir(directory,{mode:0o700});
        const archive = path.join(directory,selected.filename);
        await downloadUpdate(selected,archive,progress);
        const helperName = windows ? 'apply-update.ps1' : 'apply-update.sh';
        const helper = path.join(directory,helperName);
        await fs.copyFile(path.join(__dirname,helperName),helper);
        const log = await fs.open(path.join(directory,'update.log'),'a');
        try {
          await beforeQuit();
          if (windows) {
            const quote = value => "'"+value.replace(/'/g,"''")+"'";
            const program = await fs.readFile(helper,'utf8');
            const command = ['& {',program,'} -AppPid '+process.pid+' -Archive '+quote(archive)+' -Target '+quote(target)+
              ' -Version '+quote(selected.version)+' -Directory '+quote(directory)].join(String.fromCharCode(13,10));
            const system = process.env.SystemRoot || 'C:\\Windows';
            await detached(path.join(system,'System32','WindowsPowerShell','v1.0','powershell.exe'),
              ['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(command,'utf16le').toString('base64')],log.fd,directory);
          } else {
            await detached('/bin/sh',[helper,String(process.pid),archive,target,selected.version,directory],log.fd,directory);
          }
        } finally { await log.close(); }
        app.quit();
        return true;
      } catch (error) {
        if (directory) await fs.rm(directory,{recursive:true,force:true}).catch(() => {});
        throw error;
      } finally { pending = false; }
    }
  };
}
module.exports = {createUpdater,releaseAsset,releaseBundle,newer,downloadUpdate};
