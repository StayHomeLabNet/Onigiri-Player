const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createUpdater,releaseAsset,releaseBundle,newer} = require('../app/updater.cjs');
const {releaseRepository,version} = require('../app/package.json');

test('updater compares stable versions by numeric component', () => {
  assert.equal(newer('v0.10.0','0.9.0'),true);
  assert.equal(newer('v0.9.0','0.9.0'),false);
  assert.equal(newer('v0.9.1-beta.1','0.9.0'),false);
  assert.equal(newer('v0.8.12','0.9.0'),false);
});
test('updater requires the matching GitHub asset, architecture and digest', () => {
  const nextVersion = '99.0.0';
  const name = `Onigiri-Player-${nextVersion}-macOS-arm64.zip`;
  const release = {tag_name:'v'+nextVersion,assets:[{name,state:'uploaded',size:100,digest:'sha256:'+'a'.repeat(64),
    browser_download_url:`https://github.com/${releaseRepository}/releases/download/v${nextVersion}/${name}`}]};
  assert.equal(releaseAsset(release,{platform:'darwin',arch:'arm64'}).version,nextVersion);
  assert.equal(releaseAsset(release,{platform:'darwin',arch:'x64'}),null);
  assert.equal(releaseAsset({...release,prerelease:true},{platform:'darwin',arch:'arm64'}),null);
  const current = {...release,tag_name:'v0.9.3',assets:[{...release.assets[0],
    name:'Onigiri-Player-0.9.3-macOS-arm64.zip',
    browser_download_url:`https://github.com/${releaseRepository}/releases/download/v0.9.3/Onigiri-Player-0.9.3-macOS-arm64.zip`}]};
  assert.equal(releaseAsset(current,{platform:'darwin',arch:'arm64',current:'0.9.3'}),null);
  assert.equal(releaseAsset(current,{platform:'darwin',arch:'arm64',current:'0.9.3',allowCurrent:true}).version,'0.9.3');
  release.assets[0].digest = 'sha256:0000';
  assert.equal(releaseAsset(release,{platform:'darwin',arch:'arm64'}),null);
});

test('same-version reinstall checks the exact tagged release', async t => {
  const platform = {darwin:'macOS',win32:'Windows'}[process.platform];
  if (!platform || !['arm64','x64'].includes(process.arch)) return;
  const name = `Onigiri-Player-${version}-${platform}-${process.arch}.zip`;
  t.mock.method(globalThis,'fetch',async url => {
    assert.equal(url,`https://api.github.com/repos/${releaseRepository}/releases/tags/v${version}`);
    return Response.json({tag_name:'v'+version,assets:[{name,state:'uploaded',size:100,
      digest:'sha256:'+'a'.repeat(64),browser_download_url:`https://github.com/${releaseRepository}/releases/download/v${version}/${name}`}]});
  });
  const mac = '/Applications/Onigiri Player.app';
  const windows = 'C:\\Apps\\Onigiri Player';
  const app = process.platform === 'darwin' ? {
    isPackaged:false,getPath:() => mac+'/Contents/MacOS/Electron',getAppPath:() => mac+'/Contents/Resources/app'
  } : {
    isPackaged:false,getPath:() => windows+'\\Onigiri Player.exe',getAppPath:() => windows+'\\resources\\app'
  };
  assert.equal(releaseBundle(app),true);
  const updater = createUpdater({app,progress:() => {}});
  assert.deepEqual(await updater.check('current'),{available:true,supported:true,version,size:100,reinstall:true,needsMove:false});
});

test('updater.info returns release notes, published date, and URL', async t => {
  const platform = {darwin:'macOS',win32:'Windows'}[process.platform];
  if (!platform || !['arm64','x64'].includes(process.arch)) return;
  const nextVer = '99.0.0';
  const name = `Onigiri-Player-${nextVer}-${platform}-${process.arch}.zip`;
  const releaseUrl = `https://github.com/${releaseRepository}/releases/tag/v${nextVer}`;
  t.mock.method(globalThis,'fetch',async url => {
    assert.equal(url,`https://api.github.com/repos/${releaseRepository}/releases/latest`);
    return Response.json({
      tag_name:'v'+nextVer,
      published_at:'2026-12-03T00:00:00Z',
      html_url:releaseUrl,
      body:'### Highlights\n- New update dialog',
      assets:[{name,state:'uploaded',size:2048,digest:'sha256:'+'b'.repeat(64),
        browser_download_url:`https://github.com/${releaseRepository}/releases/download/v${nextVer}/${name}`}]
    });
  });
  const app = {isPackaged:false,getPath:() => '/tmp/dev',getAppPath:() => '/tmp/dev/app'};
  const updater = createUpdater({app,progress:() => {}});
  const info = await updater.info('latest');
  assert.equal(info.currentVersion,version);
  assert.equal(info.latestVersion,nextVer);
  assert.equal(info.publishedAt,'2026-12-03T00:00:00Z');
  assert.equal(info.releaseUrl,releaseUrl);
  assert.equal(info.notes,'### Highlights\n- New update dialog');
  assert.equal(info.filename,name);
  assert.equal(info.available,true);
  assert.equal(info.supported,false);
});

test('only the release bundle layout can use in-app updates', () => {
  const mac = '/Applications/Onigiri Player.app';
  assert.equal(releaseBundle({getPath:() => mac+'/Contents/MacOS/Electron',
    getAppPath:() => mac+'/Contents/Resources/app'},'darwin'),true);
  assert.equal(releaseBundle({getPath:() => mac+'/Contents/MacOS/Electron',
    getAppPath:() => '/Users/ti/Repos/Onigiri Player/app'},'darwin'),false);
  const windows = 'C:\\Apps\\Onigiri Player';
  assert.equal(releaseBundle({getPath:() => windows+'\\Onigiri Player.exe',
    getAppPath:() => windows+'\\resources\\app'},'win32'),true);
  assert.equal(releaseBundle({getPath:() => windows+'\\electron.exe',
    getAppPath:() => windows+'\\resources\\app'},'win32'),false);
});
