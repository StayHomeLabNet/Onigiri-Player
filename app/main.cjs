const { app, BrowserWindow, dialog, ipcMain, shell, Menu, Tray, nativeImage, powerSaveBlocker, safeStorage, clipboard, screen, globalShortcut } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const os = require('node:os');
const { randomUUID, createHash } = require('node:crypto');
const { startServer, types } = require('./server.cjs');
const tools = require('./media-tools.cjs');
const tts = require('./tts.cjs');
const services = require('./services.cjs');
const aiSupport = require('./ai.cjs');
const locale = require('./locales.js');
const {appMenu} = require('./app-menu.cjs');
const { createUpdater } = require('./updater.cjs');
const { createCredentialStore } = require('./credential-store.cjs');
const {lanCertificate} = require('./lan-tls.cjs');
const {matchPlaylist,playlistText} = require('./playlists.cjs');
const dlna = require('./dlna.cjs');
const smb = require('./smb.cjs');
const mainPage = path.join(__dirname,'index.html');
const mainPageUrl = pathToFileURL(mainPage).href;
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');

let window, loopback, lan, saveFile, blocker, lanAddress, tray, isQuitting = false;
const folderWatchers = new Map();
let watchDebounce;
const registeredGlobalPanic = new Set();
const acceleratorKeyMap = {
  Space:'Space',Escape:'Escape',Tab:'Tab',Enter:'Return',NumpadEnter:'Return',Backspace:'Backspace',Delete:'Delete',
  Insert:'Insert',Home:'Home',End:'End',PageUp:'PageUp',PageDown:'PageDown',
  ArrowUp:'Up',ArrowDown:'Down',ArrowLeft:'Left',ArrowRight:'Right',
  Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Backquote:'`',Comma:',',Period:'.',Slash:'/',
  PrintScreen:'PrintScreen',ScrollLock:'ScrollLock',Pause:'Pause'
};
function bindingToAccelerator(binding) {
  if (!binding || typeof binding !== 'object' || !binding.code) return '';
  const code = String(binding.code);
  let key = '';
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
  else if (/^F([1-9]|1\d|2[0-4])$/.test(code)) key = code;
  else if (/^Numpad[0-9]$/.test(code)) key = 'num' + code.slice(6);
  else if (Object.hasOwn(acceleratorKeyMap,code)) key = acceleratorKeyMap[code];
  if (!key) return '';
  const hasModifier = Boolean(binding.ctrlKey || binding.altKey || binding.shiftKey || binding.metaKey);
  const isFunctionKey = /^F([1-9]|1\d|2[0-4])$/.test(code) || ['PrintScreen','ScrollLock','Pause'].includes(code);
  if (!hasModifier && !isFunctionKey) return '';
  const mods = [];
  if (binding.ctrlKey) mods.push('Control');
  if (binding.altKey) mods.push('Alt');
  if (binding.shiftKey) mods.push('Shift');
  if (binding.metaKey) mods.push('Super');
  return [...mods,key].join('+');
}
function syncGlobalPanicShortcuts(list = []) {
  for (const acc of registeredGlobalPanic) {
    try { globalShortcut.unregister(acc); } catch {}
  }
  registeredGlobalPanic.clear();
  const registered = [], failed = [];
  const seen = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    const acc = bindingToAccelerator(item);
    if (!acc || seen.has(acc)) continue;
    seen.add(acc);
    let ok = false;
    try {
      ok = globalShortcut.register(acc,() => {
        if (window && !window.isDestroyed()) window.webContents.send('panicToggle');
      });
    } catch { ok = false; }
    if (ok) { registeredGlobalPanic.add(acc); registered.push(acc); }
    else failed.push(item.label || acc);
  }
  return {registered,failed};
}
const registeredMediaKeys = new Set();
function syncGlobalMediaKeys(enabled = true) {
  for (const acc of registeredMediaKeys) {
    try { globalShortcut.unregister(acc); } catch {}
  }
  registeredMediaKeys.clear();
  if (!enabled) return;
  const map = {
    MediaPlayPause:'toggle',
    MediaNextTrack:'next',
    MediaPreviousTrack:'previous',
    MediaStop:'stop'
  };
  for (const [acc,action] of Object.entries(map)) {
    try {
      if (globalShortcut.register(acc, () => {
        if (window && !window.isDestroyed()) window.webContents.send('control',{action,value:0,fromMediaKey:true});
      })) {
        registeredMediaKeys.add(acc);
      }
    } catch {}
  }
}
let options = {};
let conversionDir, converter, transcript, youtube, ai;
let ttsCacheState = {state:'idle',completed:0,total:0,created:0,skipped:0};
const exportsById = new Map();
const inspections = new Map();
const config = () => options.integrations || {};
const translated = (ja,en) => locale.translate(options.language,en,ja);
const allowDevTools = !app.isPackaged || process.env.ONIGIRI_DEVTOOLS === '1';
function setMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate(appMenu(process.platform,options.language,id => window?.webContents.send('menu',id),{allowDevTools})));
}
const shareItem = id => files.get(id) || (services.youtubeId.test(options.external?.[id]?.youtube) ? options.external[id] : null);
const localFile = id => {
  const file = files.get(id)?.path;
  if (!file) throw Error('Select a local media file.');
  return file;
};
const mediaTarget = id => {
  const item = files.get(id);
  if (item?.dlna?.url) return item.dlna.url;
  if (item?.path) return item.path;
  throw Error('Select a media file.');
};
let oldBounds;
let shared = new Set();
let playback = {};
let writes = Promise.resolve();
const files = new Map();
const mediaExtensions = Object.keys(types).filter(ext => ext !== 'vtt');
const publicItem = ({id,name,path:file,dlna:dlnaInfo,importRoot,addedAt,missing}) => {
  const location = dlnaInfo ? (dlnaInfo.serverName || 'DLNA') : (importRoot || path.dirname(file || ''));
  const sourceType = dlnaInfo ? 'dlna' : (smb.isNetworkUncPath(file) ? 'smb' : 'local');
  return {
    id,name,
    folder:dlnaInfo ? location : (path.basename(location) || location),
    folderId:createHash('sha256').update(dlnaInfo ? `dlna:${dlnaInfo.serverId || location}` : location).digest('hex').slice(0,20),
    ext:dlnaInfo?.ext || path.extname(file || name || '').slice(1).toLowerCase(),
    sourceType,
    addedAt:addedAt || 0,
    missing:Boolean(missing)
  };
};
async function registerFolder(root, folderOptions = {}) {
  const includeSubfolders = Boolean(folderOptions.includeSubfolders);
  const rawMax = folderOptions.maxFiles;
  const maxFiles = Number.isFinite(Number(rawMax)) ? Math.max(0,Math.floor(Number(rawMax))) : 2000;
  const unlimited = maxFiles === 0;
  const maxVisited = unlimited ? 50000 : Math.max(4000,maxFiles * 2);
  const pending = [root], paths = [];
  let visited = 0;
  while (pending.length && (unlimited || paths.length < maxFiles) && visited++ < maxVisited) {
    const dir = pending.shift();
    const entries = await fs.readdir(dir,{withFileTypes:true}).catch(error => {
      if (dir === root) throw error;
      return [];
    });
    for (const entry of entries.sort((a,b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir,entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        if (includeSubfolders) pending.push(full);
      } else if (entry.isFile() && !entry.name.startsWith('.') && mediaExtensions.includes(path.extname(entry.name).slice(1).toLowerCase())) {
        paths.push(full);
        if (!unlimited && paths.length >= maxFiles) break;
      }
    }
  }
  return register(paths,root);
}
async function registerDropped(paths, folderOptions = {}) {
  const filePaths = [], dirPaths = [];
  for (const target of Array.isArray(paths) ? paths : []) {
    const stat = await fs.stat(target).catch(() => null);
    if (stat?.isDirectory()) dirPaths.push(target);
    else if (stat?.isFile()) filePaths.push(target);
  }
  const fileEntries = filePaths.length ? await register(filePaths) : [];
  const folderEntries = [];
  const seen = new Set();
  const folderOpts = {
    includeSubfolders:Boolean(folderOptions?.includeSubfolders ?? options.folderIncludeSubfolders ?? false),
    maxFiles:folderOptions?.maxFiles ?? options.folderMaxFiles ?? 2000
  };
  for (const dir of dirPaths) {
    for (const item of await registerFolder(dir,folderOpts)) {
      if (!seen.has(item.id)) { seen.add(item.id); folderEntries.push(item); }
    }
  }
  return {fileEntries,folderEntries};
}
const interfaces = () => Object.values(os.networkInterfaces()).flat().filter(item => item.family === 'IPv4' && !item.internal).map(item => item.address);
const settings = () => ({version:app.getVersion(),aiProviders:aiSupport.providers,ttsProviders:tts.providers,files:[...files.values()].map(publicItem),options,shared:[...shared], conversion: Boolean(config().convert),subtitleShares:[...files.values()].filter(item => item.subtitles?.length).map(item => item.id),url:loopback.url,key:loopback.desktopKey});
function persist() {
  const snapshot = JSON.stringify({options:{...options,youtubeExports:Object.fromEntries(exportsById)},files:[...files.values()],shared:[...shared]});
  writes = writes.catch(() => {}).then(async () => {
    await fs.writeFile(saveFile + '.tmp', snapshot);
    await fs.rename(saveFile + '.tmp',saveFile);
  });
  writes.catch(error => console.error('Could not save player data', error));
  return writes;
}
async function refreshMissingStatus() {
  let changed = false;
  for (const item of files.values()) {
    if (!item.path) continue;
    const exists = Boolean((await fs.stat(item.path).catch(() => null))?.isFile());
    const missing = !exists;
    if (Boolean(item.missing) !== missing) {
      item.missing = missing;
      changed = true;
    }
  }
  if (changed) await persist();
  return changed;
}
async function pruneMissingFiles() {
  let changed = false;
  for (const [id,item] of [...files]) {
    if (item.path && !(await fs.stat(item.path).catch(() => null))?.isFile()) {
      files.delete(id);
      shared.delete(id);
      changed = true;
    }
  }
  if (changed) {
    loopback?.refreshShares();
    lan?.refreshShares();
    await persist();
  }
}
function syncWatchFolders() {
  const wanted = new Set(Array.isArray(options.watchFolders) ? options.watchFolders.filter(Boolean) : []);
  for (const [dir,watcher] of [...folderWatchers]) {
    if (!wanted.has(dir)) {
      try { watcher.close(); } catch {}
      folderWatchers.delete(dir);
    }
  }
  if (smokeDirectory) return;
  for (const dir of wanted) {
    if (folderWatchers.has(dir)) continue;
    try {
      const watcher = fsSync.watch(dir,{persistent:false},() => {
        clearTimeout(watchDebounce);
        watchDebounce = setTimeout(async () => {
          try {
            const before = new Set(files.keys());
            await registerFolder(dir,{includeSubfolders:true,maxFiles:2000});
            await refreshMissingStatus();
            const added = [...files.values()].filter(item => !before.has(item.id)).map(publicItem);
            if (added.length || true) {
              window?.webContents.send('libraryUpdated',{added,files:[...files.values()].map(publicItem)});
            }
          } catch {}
        },1200);
      });
      watcher.on('error',() => {});
      folderWatchers.set(dir,watcher);
    } catch {}
  }
}
function updateTrayMenu() {
  if (!tray) return;
  const title = playback?.title ? String(playback.title).slice(0,48) : 'Onigiri Player';
  const playing = Boolean(playback?.playing);
  const menu = Menu.buildFromTemplate([
    {label:title,enabled:false},
    {type:'separator'},
    {label:translated(playing ? '一時停止' : '再生',playing ? 'Pause' : 'Play'),click:() => window?.webContents.send('control',{action:'toggle'})},
    {label:translated('前の曲','Previous'),click:() => window?.webContents.send('control',{action:'previous'})},
    {label:translated('次の曲','Next'),click:() => window?.webContents.send('control',{action:'next'})},
    {type:'separator'},
    {label:translated('ウインドウを表示','Show Window'),click:() => { if (!window || window.isDestroyed()) createWindow().catch(console.error); else { window.show(); window.focus(); } }},
    {label:translated('終了','Quit'),click:() => { isQuitting = true; app.quit(); }}
  ]);
  tray.setContextMenu(menu);
}
function ensureTray(enable) {
  if (smokeDirectory) return;
  if (!enable) {
    if (tray) { tray.destroy(); tray = undefined; }
    return;
  }
  if (!tray) {
    const img = nativeImage.createFromPath(path.join(__dirname,'icon.png')).resize({width:18,height:18});
    tray = new Tray(img);
    tray.setToolTip('Onigiri Player');
    tray.on('click',() => {
      if (!window || window.isDestroyed()) createWindow().catch(console.error);
      else if (window.isVisible()) window.focus();
      else { window.show(); window.focus(); }
    });
  }
  updateTrayMenu();
}
async function register(paths,importRoot) {
  const result = [];
  for (const file of paths) {
    if (!mediaExtensions.includes(path.extname(file).slice(1).toLowerCase())) continue;
    if (!(await fs.stat(file).catch(() => null))?.isFile()) continue;
    let item = [...files.values()].find(candidate => candidate.path === file);
    if (!item) {
      item = {id:randomUUID(),name:path.basename(file),path:file,addedAt:Date.now(),missing:false};
      files.set(item.id,item);
    } else {
      item.missing = false;
      if (!item.addedAt) item.addedAt = Date.now();
    }
    if (importRoot) item.importRoot = importRoot;
    result.push(publicItem(item));
  }
  await persist();
  return result;
}
async function registerDlnaItems({ items = [], serverName = 'DLNA', shareToLan = false } = {}) {
  const result = [];
  for (const raw of Array.isArray(items) ? items : []) {
    const url = String(raw?.url || '').trim();
    if (!url || !(await dlna.isAllowedDlnaUrl(url))) continue;
    let item = [...files.values()].find(candidate => candidate.dlna?.url === url);
    if (!item) {
      const ext = String(raw?.ext || dlna.inferExtension(url, raw?.mime, raw?.mediaClass) || '').toLowerCase();
      item = {
        id: randomUUID(),
        name: String(raw?.title || raw?.name || path.basename(new URL(url).pathname) || 'DLNA Media'),
        path: '',
        dlna: {
          url,
          serverName: String(serverName || raw?.serverName || 'DLNA'),
          serverId: String(raw?.serverId || ''),
          objectId: String(raw?.objectId || raw?.id || ''),
          mime: String(raw?.mime || ''),
          ext,
          mediaType: raw?.mediaType === 'video' ? 'video' : 'audio',
          artUrl: /^https?:\/\//i.test(String(raw?.artUrl || '')) ? String(raw.artUrl) : ''
        },
        addedAt: Date.now(),
        missing: false
      };
      files.set(item.id, item);
    } else {
      item.missing = false;
    }
    if (shareToLan) shared.add(item.id);
    result.push(publicItem(item));
  }
  await persist();
  if (shareToLan) {
    loopback?.refreshShares();
    lan?.refreshShares();
  }
  if (result.length && window && !window.isDestroyed()) {
    window.webContents.send('libraryUpdated', {added: result, files: [...files.values()].map(publicItem)});
  }
  return result;
}
async function connectSmbAndRegister({ target, username = '', password = '', watch = true, shareToLan = false, browseOnly = false } = {}) {
  const mounted = await smb.connectSmb({ target, username, password });
  if (browseOnly) {
    return { mountPath: mounted.mountPath, label: mounted.label, host: mounted.host, share: mounted.share, added: [] };
  }
  const added = await registerFolder(mounted.mountPath, { includeSubfolders: true, maxFiles: 2000 });
  if (watch) {
    options.watchFolders = [...new Set([...(options.watchFolders || []), mounted.mountPath])];
    syncWatchers();
  }
  if (shareToLan && added.length) {
    for (const item of added) shared.add(item.id);
    loopback?.refreshShares();
    lan?.refreshShares();
  }
  await persist();
  const allFiles = [...files.values()].map(publicItem);
  if (window && !window.isDestroyed()) {
    window.webContents.send('libraryUpdated', {added, files: allFiles});
  }
  return { mountPath: mounted.mountPath, label: mounted.label, host: mounted.host, share: mounted.share, added, files: allFiles };
}
async function registerSmbSelection({ paths = [], folderPath = '', rootPath = '', shareToLan = false, watch = false } = {}) {
  let added = [];
  if (folderPath) {
    if (rootPath && !smb.isWithinRoot(rootPath, folderPath)) throw Error('Folder is outside SMB share.');
    added = await registerFolder(folderPath, { includeSubfolders: false, maxFiles: 2000 });
    if (watch) {
      options.watchFolders = [...new Set([...(options.watchFolders || []), folderPath])];
      syncWatchers();
    }
  } else if (Array.isArray(paths) && paths.length) {
    const safePaths = rootPath ? paths.filter(p => smb.isWithinRoot(rootPath, p)) : paths;
    added = await register(safePaths);
  }
  if (shareToLan && added.length) {
    for (const item of added) shared.add(item.id);
    loopback?.refreshShares();
    lan?.refreshShares();
  }
  await persist();
  const allFiles = [...files.values()].map(publicItem);
  if (added.length && window && !window.isDestroyed()) {
    window.webContents.send('libraryUpdated', {added, files: allFiles});
  }
  return { added, files: allFiles };
}
function handle(name, callback) {
  ipcMain.handle(name, (event,...args) => {
    if (!window || window.isDestroyed() || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame ||
        event.senderFrame?.url !== mainPageUrl) throw Error('Invalid sender');
    return callback(...args);
  });
}
const start = async (address,protocol = options.lanProtocol === 'https' ? 'https' : 'http') => {
  if (address === '127.0.0.1') protocol = 'http';
  const tls = protocol === 'https' ? await lanCertificate(app.getPath('userData'),address) : null;
  const server = await startServer({address,files,shared:() => shared,shareItem,state:() => playback,converter,tls,protocol,
    sessionMinutes:options.lanSessionMinutes ?? 120,codeMinutes:options.lanCodeMinutes ?? 10,conversion:() => Boolean(config().convert),
    lanModes:() => ({video:options.lanModes?.video !== false,music:options.lanModes?.music !== false,relax:options.lanModes?.relax !== false,meditation:options.lanModes?.meditation !== false,workout:options.lanModes?.workout !== false}),
    onDlnaAdd:registerDlnaItems,onSmbConnect:connectSmbAndRegister,onSmbAdd:registerSmbSelection,
    control:command => window?.webContents.send('control', command)});
  return Object.assign(server,{protocol,fingerprint:tls?.fingerprint,trustFingerprint:tls?.trustFingerprint,certificate:tls?.trust});
};
async function createWindow() {
  window = new BrowserWindow({width:1370,height:820,minWidth:620,minHeight:580,backgroundColor:'#0f1219',icon:path.join(__dirname,'icon.png'),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,backgroundThrottling:false,devTools:allowDevTools}});
  const session = window.webContents.session;
  const permit = (contents,permission,{isMainFrame,requestingUrl} = {}) => {
    if (contents !== window?.webContents || contents.getURL() !== mainPageUrl) return false;
    if (isMainFrame) return ['fullscreen','loopback-network','local-network-access','speaker-selection','media'].includes(permission);
    const url = URL.parse(requestingUrl || '');
    if (url?.origin === 'https://www.youtube-nocookie.com') return ['fullscreen','mediaKeySystem'].includes(permission);
    return permission === 'fullscreen' && url?.origin === loopback.url && /^\/youtube\/[\w-]{11}$/.test(url.pathname);
  };
  session.setPermissionCheckHandler((contents,permission,_origin,details) => permit(contents,permission,details));
  session.setPermissionRequestHandler((contents,permission,callback,details) => callback(permit(contents,permission,details)));
  window.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  window.webContents.on('will-navigate', e => e.preventDefault());
  window.on('enter-full-screen',() => window.webContents.send('fullscreen',true));
  window.on('leave-full-screen',() => window.webContents.send('fullscreen',false));
  window.on('close',event => {
    if (!isQuitting && !smokeDirectory && options.trayOnClose) {
      event.preventDefault();
      ensureTray(true);
      window.hide();
    }
  });
  await window.loadFile(mainPage);
}
let smokeDirectory;
if (process.env.ONIGIRI_SMOKE === '1' || process.env.ONIGIRI_SETTINGS_SMOKE === '1') {
  smokeDirectory = require('node:fs').mkdtempSync(path.join(os.tmpdir(),'onigiri-smoke-'));
  app.setPath('userData',smokeDirectory);
}
app.whenReady().then(async () => {
  const dir = app.getPath('userData');
  await fs.mkdir(dir,{recursive:true});
  saveFile = path.join(dir,'library.json');
  const {read:readCredentials,write:writeCredentials,clearKeys:clearCredentialKeys} = createCredentialStore(path.join(dir,'credentials.enc'),safeStorage);
  async function integrationStatus() {
    const result = await readCredentials().catch(() => null);
    if (!result) return {storageUnavailable:true};
    return {key:Boolean(result.key),client:Boolean(result.client),connected:Boolean(result.refresh),aiKeys:aiSupport.keyFlags(result)};
  }
  conversionDir = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-convert-'));
  converter = tools.createConverter(conversionDir,config);
  youtube = services.createYouTube({read:readCredentials,write:writeCredentials,openExternal:url => shell.openExternal(url)});
  try {
    const saved = JSON.parse(await fs.readFile(saveFile,'utf8'));
    options = saved.options || {};
    for (const [id,value] of Object.entries(options.youtubeExports || {})) exportsById.set(id,value);
    for (const item of saved.files || []) files.set(item.id,item);
    shared = new Set(saved.shared || []);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(error);
  }
  await pruneMissingFiles();
  if (!locale.supported(options.language)) options.language = locale.detect([...app.getPreferredSystemLanguages(),app.getLocale()]);
  loopback = await start('127.0.0.1');
  const updater = createUpdater({app,progress:value => window?.webContents.send('updateProgress',value)});
  handle('updateCheck',mode => updater.check(mode === 'current' ? 'current' : 'latest'));
  handle('updateInfo',mode => updater.info(mode === 'current' ? 'current' : 'latest'));
  handle('updateInstall',() => updater.install(() => writes));
  handle('updateSave',async defaultName => {
    const name = path.basename(String(defaultName || 'Onigiri-Player.zip')).slice(0,120) || 'Onigiri-Player.zip';
    const selected = await dialog.showSaveDialog(window,{defaultPath:name,filters:[{name:'ZIP Archive',extensions:['zip']}]});
    if (selected.canceled || !selected.filePath) return null;
    return updater.saveInstaller(selected.filePath);
  });
  handle('updateOpenRelease',url => {
    const prefix = `https://github.com/${require('./package.json').releaseRepository}/releases`;
    if (typeof url === 'string' && url.startsWith(prefix)) return shell.openExternal(url);
    return shell.openExternal(prefix);
  });
  handle('openManual',() => {
    const url = options.language === 'ja'
      ? 'https://stayhomelab.net/help/onigiri-player/'
      : 'https://stayhomelab.net/en/help/onigiri-player/';
    return shell.openExternal(url);
  });
  handle('initial', settings);
  handle('files', async () => { await refreshMissingStatus(); return [...files.values()].map(publicItem); });
  handle('pruneMissing', async () => { await pruneMissingFiles(); return [...files.values()].map(publicItem); });
  handle('relocateFile', async id => {
    const item = files.get(id);
    if (!item) throw Error('Item not found.');
    const selected = await dialog.showOpenDialog(window,{properties:['openFile'],filters:[{name:'Media',extensions:mediaExtensions}]});
    if (selected.canceled || !selected.filePaths[0]) return null;
    const newPath = selected.filePaths[0];
    item.path = newPath;
    item.name = path.basename(newPath);
    item.missing = false;
    inspections.delete(id);
    loopback?.refreshShares();
    lan?.refreshShares();
    await persist();
    return publicItem(item);
  });
  handle('watchFolderAdd', async () => {
    const selected = await dialog.showOpenDialog(window,{properties:['openDirectory']});
    if (selected.canceled || !selected.filePaths[0]) return null;
    const dir = selected.filePaths[0];
    options.watchFolders = [...new Set([...(options.watchFolders || []),dir])];
    const before = new Set(files.keys());
    await registerFolder(dir,{includeSubfolders:true,maxFiles:2000});
    await refreshMissingStatus();
    syncWatchFolders();
    await persist();
    const added = [...files.values()].filter(item => !before.has(item.id)).map(publicItem);
    return {folders:options.watchFolders,added,files:[...files.values()].map(publicItem)};
  });
  handle('watchFolderRemove', async dir => {
    options.watchFolders = (options.watchFolders || []).filter(item => item !== dir);
    syncWatchFolders();
    await persist();
    return {folders:options.watchFolders};
  });
  handle('watchFolderScan', async () => {
    const before = new Set(files.keys());
    for (const dir of options.watchFolders || []) {
      await registerFolder(dir,{includeSubfolders:true,maxFiles:2000}).catch(() => {});
    }
    await refreshMissingStatus();
    await persist();
    const added = [...files.values()].filter(item => !before.has(item.id)).map(publicItem);
    return {added,files:[...files.values()].map(publicItem)};
  });
  handle('exportClip', async ({id,start,end,format = 'mp3'} = {}) => {
    const file = localFile(id);
    const fmt = ['mp3','wav','flac','mp4'].includes(format) ? format : 'mp3';
    const stem = path.basename(file,path.extname(file));
    const selected = await dialog.showSaveDialog(window,{
      defaultPath:`${stem}-clip.${fmt}`,
      filters:[{name:fmt.toUpperCase(),extensions:[fmt]}]
    });
    if (selected.canceled || !selected.filePath) return null;
    return tools.exportClip(file,config(),{start,end,output:selected.filePath,format:fmt});
  });
  const playlistCatalog = () => [...files.values(),...Object.values(options.external || {}).filter(item => item?.url || item?.youtube)];
  handle('playlistMatch',entries => {
    if (!Array.isArray(entries) || entries.length > 2000) throw Error('Playlist has too many entries.');
    return matchPlaylist(entries,playlistCatalog());
  });
  handle('playlistExport',ids => {
    if (!Array.isArray(ids) || ids.length > 2000) throw Error('Playlist has too many entries.');
    return playlistText(ids,playlistCatalog(),options.metadata);
  });
  handle('removeFile', async id => {
    if (typeof id !== 'string') return false;
    const removed = files.delete(id);
    shared.delete(id);
    if (removed) {
      loopback?.refreshShares();
      lan?.refreshShares();
      await persist();
    }
    return removed;
  });
  handle('clearLibrary', async () => {
    files.clear();
    shared.clear();
    loopback?.refreshShares();
    lan?.refreshShares();
    await persist();
    return true;
  });
  handle('persist', value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid settings payload.');
    const previous = options.integrations?.convert;
    const prevLanSnapshot = JSON.stringify({
      convert:Boolean(config().convert),
      lanModes:options.lanModes || null,
      external:options.external || null
    });
    const language = options.language;
    const prevGlobalPanic = JSON.stringify(options.globalPanicKeys || []);
    const prevGlobalMedia = Boolean(options.globalMediaKeys);
    options = value;
    if (JSON.stringify(options.globalPanicKeys || []) !== prevGlobalPanic) {
      syncGlobalPanicShortcuts(options.globalPanicKeys);
    }
    if (Boolean(options.globalMediaKeys) !== prevGlobalMedia) {
      syncGlobalMediaKeys(Boolean(options.globalMediaKeys));
    }
    lan?.setPolicy({sessionMinutes:options.lanSessionMinutes,codeMinutes:options.lanCodeMinutes});
    if (!locale.supported(options.language)) options.language = language;
    if (options.language !== language) { setMenu(); updateTrayMenu(); }
    if (previous && !config().convert) converter.abort();
    syncWatchFolders();
    ensureTray(Boolean(options.trayOnClose));
    const nextLanSnapshot = JSON.stringify({
      convert:Boolean(config().convert),
      lanModes:options.lanModes || null,
      external:options.external || null
    });
    if (nextLanSnapshot !== prevLanSnapshot) {
      loopback?.refreshShares();
      lan?.refreshShares();
    }
    return persist();
  });
  handle('sidecarSubtitles', async id => {
    const item = files.get(id);
    if (!item?.path) return [];
    const dir = path.dirname(item.path);
    const stem = path.basename(item.path,path.extname(item.path)).toLowerCase();
    const entries = await fs.readdir(dir,{withFileTypes:true}).catch(() => []);
    const result = [];
    for (const entry of entries) {
      if (result.length >= 12) break;
      if (!entry.isFile() || entry.isSymbolicLink()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!['.srt','.vtt','.lrc'].includes(ext)) continue;
      const base = entry.name.slice(0,-ext.length).toLowerCase();
      if (base !== stem && !base.startsWith(stem+'.')) continue;
      const full = path.join(dir,entry.name);
      const stat = await fs.lstat(full).catch(() => null);
      if (!stat?.isFile() || stat.isSymbolicLink() || stat.size > 2*1024*1024) continue;
      const text = await fs.readFile(full,'utf8').catch(() => '');
      if (text) result.push({name:entry.name,text});
    }
    return result;
  });
  handle('inspect', async id => {
    const item = files.get(id);
    if (item?.dlna?.url) {
      const old = inspections.get(id);
      if (old?.stamp === item.dlna.url) return old.promise;
      const promise = tools.probe(item.dlna.url,config()).catch(error => { inspections.delete(id); throw error; });
      inspections.set(id,{stamp:item.dlna.url,promise});
      return promise;
    }
    const file = localFile(id);
    const info = await fs.stat(file);
    const old = inspections.get(id);
    if (old?.stamp === info.mtimeMs) return old.promise;
    const promise = tools.probe(file,config()).catch(error => { inspections.delete(id); throw error; });
    inspections.set(id,{stamp:info.mtimeMs,promise});
    return promise;
  });
  handle('extract', (id,stream,artwork) => tools.extract(mediaTarget(id),config(),stream,artwork));
  handle('transcribe', async (id,language) => {
    if (transcript) throw Error('A transcription is already in progress.');
    if (!/^(auto|[a-z]{2,3})$/.test(String(language || '').toLowerCase())) throw Error('Invalid ISO language code.');
    language = String(language).toLowerCase();
    const abort = new AbortController();
    transcript = abort;
    try { return await tools.transcribe(localFile(id),config(),language,abort.signal); }
    finally { if (transcript === abort) transcript = undefined; }
  });
  handle('cancelTranscript', () => transcript?.abort());
  handle('integrationStatus',integrationStatus);
  handle('clearPersonalCredentials',async scope => {
    if (!['ai','youtube','all'].includes(scope)) throw Error('Invalid data category');
    const aiKeys = Object.keys(aiSupport.providers).filter(id => aiSupport.providers[id].kind === 'api').map(id => 'ai:'+id);
    const ttsKeys = ['tts:google','tts:openai'];
    const keys = scope === 'ai' ? aiKeys : scope === 'youtube' ? ['key','client','refresh'] : [...aiKeys,...ttsKeys,'key','client','refresh'];
    if (scope !== 'youtube') ai?.close();
    await clearCredentialKeys(keys);
    if (scope !== 'ai') { exportsById.clear(); options.youtubeExports = {}; await persist(); }
    return true;
  });
  handle('aiDiscover',() => aiSupport.discoverAI({configuration:config,readCredentials}));
  handle('aiModels',(provider,overrideExecutable) => aiSupport.listAIModels(provider,{
    configuration:config,overrideExecutable:typeof overrideExecutable === 'string' && overrideExecutable.length <= 4096 ? overrideExecutable : '',readCredentials,
    tokenProvider:signal => aiSupport.cloudToken(signal)
  }));
  handle('youtubeKey',async value => {
    if (typeof value !== 'string' || !/^[\w-]{0,200}$/.test(value.trim())) return {ok:false,code:'invalidKey'};
    try {
      window.show();
      app.focus({steal:true});
      await writeCredentials({key:value.trim() || undefined});
      return {ok:true};
    }
    catch { return {ok:false,code:'storage'}; }
  });
  handle('youtubeSetup',page => {
    const urls = {
      guide:'https://developers.google.com/youtube/data/getting-started',
      api:'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
      credentials:'https://console.cloud.google.com/apis/credentials'
    };
    if (Object.hasOwn(urls,page)) return shell.openExternal(urls[page]);
  });
  handle('mediaToolDetect',() => tools.detectTools({}));
  handle('mediaToolStatus',paths => tools.toolStatus(paths));
  handle('mediaToolSetup',page => {
    const urls = {
      ffmpeg:'https://ffmpeg.org/download.html',
      whisper:process.platform === 'win32' ? 'https://github.com/ggml-org/whisper.cpp/releases/tag/b5907' : 'https://github.com/ggml-org/whisper.cpp/releases',
      model:'https://huggingface.co/ggerganov/whisper.cpp/tree/main'
    };
    if (Object.hasOwn(urls,page)) return shell.openExternal(urls[page]);
  });
  handle('mediaToolPick',async kind => {
    const filters = kind === 'model' ?
      [{name:'Whisper model',extensions:['bin']},{name:'All files',extensions:['*']}] :
      process.platform === 'win32' ? [{name:'Windows executable',extensions:['exe']},{name:'All files',extensions:['*']}] :
      [{name:'All files',extensions:['*']}];
    const answer = await dialog.showOpenDialog(window,{properties:['openFile'],filters});
    return answer.canceled ? '' : answer.filePaths[0] || '';
  });
  handle('ttsDiagnose',() => tts.diagnoseMachine());
  handle('ttsPythonDetect',() => tts.findPython());
  handle('ttsPythonSetup',action => {
    const setup = tts.pythonSetup();
    if (action === 'open') return shell.openExternal(setup.url);
    return setup;
  });
  const ttsInstaller = require('./tts-install.cjs').createInstaller({root:path.join(dir,'models','tts'),progress:value => window?.webContents.send('ttsInstallProgress',value)});
  handle('ttsInstall',async (id,pythonPath = '') => {
    const found = await tts.findPython();
    if (found?.path) return ttsInstaller.install(id,found.path);
    if (typeof pythonPath === 'string' && path.isAbsolute(pythonPath)) return ttsInstaller.install(id,pythonPath);
    const python = await dialog.showOpenDialog(window,{title:translated('Python 3.10～3.12を選択','Choose Python 3.10–3.12'),message:translated('ローカル音声エンジンの導入にはPython 3.10〜3.12が必要です。','Python 3.10–3.12 is required for local voice engine installation.'),properties:['openFile']});
    if (python.canceled) return null;
    return ttsInstaller.install(id,python.filePaths[0]);
  });
  handle('ttsInstallCancel',() => ttsInstaller.cancel());
  handle('ttsDetect',configured => tts.detect({userData:dir,readCredentials,configured:configured && typeof configured === 'object' ? configured : {}}));
  handle('ttsTest',(id,executable,model,voiceGender) => tts.test({id,executable,model,voiceGender:voiceGender || config().tts?.voiceGender || 'auto',readCredentials}));
  const ttsConfiguration = () => config().tts || {};
  const ttsArguments = (language = 'ja') => {
    const selected = ttsConfiguration();
    return {id:selected.provider || 'native',language,style:selected.style || 'auto',voiceGender:selected.voiceGender || 'auto',executable:selected.executable,model:selected.modelPath,readCredentials};
  };
  handle('ttsCacheProgress',() => ttsCacheState);
  handle('ttsCacheList',() => tts.listCache(dir));
  handle('ttsCacheRead',async id => {
    const cached = await tts.readCache(dir,String(id || ''));
    if (!cached) return null;
    return {id:cached.id,mime:cached.metadata.mime,data:(await fs.readFile(cached.audio)).toString('base64'),metadata:cached.metadata};
  });
  handle('ttsCacheDelete',id => tts.deleteCache(dir,String(id || '')));
  handle('ttsCacheClear',() => tts.clearCache(dir));
  handle('ttsCachePrepare',(texts,language = 'ja',draft) => {
    const selected = ttsArguments(language);
    if (draft && tts.providers[draft.provider]) Object.assign(selected,{id:draft.provider,style:draft.style || 'auto',voiceGender:draft.voiceGender || 'auto',executable:String(draft.executable || ''),model:String(draft.modelPath || '')});
    const requested = Array.isArray(texts) ? texts.filter(text => typeof text === 'string').slice(0,200) : [];
    if (selected.id === 'native' || !requested.length) {
      ttsCacheState = {state:'complete',completed:requested.length,total:requested.length,created:0,skipped:requested.length};
      return Promise.resolve(ttsCacheState);
    }
    const onProgress = progress => {
      ttsCacheState = {...ttsCacheState,...progress};
      window?.webContents.send('ttsCacheProgress',ttsCacheState);
    };
    return tts.prepareCache({root:dir,texts:requested,...selected,onProgress}).then(result => {
      ttsCacheState = {...ttsCacheState,state:'complete',completed:requested.length,total:requested.length,created:result.created,skipped:result.skipped};
      window?.webContents.send('ttsCacheProgress',ttsCacheState);
      return result;
    }).catch(error => {
      ttsCacheState = {...ttsCacheState,state:'error',error:error.message};
      window?.webContents.send('ttsCacheProgress',ttsCacheState);
      throw error;
    });
  });
  handle('ttsCacheRegenerate',async id => {
    const cached = await tts.readCache(dir,String(id || ''));
    if (!cached) return {ok:false,error:'not-found'};
    const selected = ttsArguments(cached.metadata.language || 'ja');
    if (selected.id === 'native') return {ok:false,error:'native-not-cacheable'};
    const result = await tts.synthesizeCached({root:dir,text:cached.metadata.text,...selected,force:true});
    if (result.ok && result.cacheId && result.cacheId !== cached.id) await tts.deleteCache(dir,cached.id);
    return result;
  });
  handle('ttsSpeak',(text,language,style,voiceGender,cache = false) => {
    const selected = config().tts || {};
    const args = {id:selected.provider || 'native',text,language,style:style || selected.style || 'auto',voiceGender:voiceGender || selected.voiceGender || 'auto',executable:selected.executable,model:selected.modelPath,readCredentials};
    return cache ? tts.synthesizeCached({root:dir,...args}) : tts.synthesize(args);
  });
  handle('ttsKey',async (provider,value) => {
    if (!['google','openai'].includes(provider) || typeof value !== 'string' || value.length > 2048 || /[^\x21-\x7e]/.test(value)) return {ok:false,code:'invalidKey'};
    try { await writeCredentials({['tts:'+provider]:value.trim() || undefined}); return {ok:true}; }
    catch { return {ok:false,code:'storage'}; }
  });
  handle('ttsSetup',provider => {
    const item = tts.providers[provider];
    if (item?.setup) return shell.openExternal(item.setup);
    if (item?.docs) return shell.openExternal(item.docs);
  });
  handle('ttsPick',async kind => {
    const properties = kind === 'folder' ? ['openDirectory'] : ['openFile'];
    const filters = kind === 'model' ? [{name:'TTS model',extensions:['onnx','bin','safetensors']},{name:'All files',extensions:['*']}] :
      [{name:'Executable',extensions:process.platform === 'win32' ? ['exe'] : ['*']},{name:'All files',extensions:['*']}];
    const answer = await dialog.showOpenDialog(window,{properties,filters});
    return answer.canceled ? '' : answer.filePaths[0] || '';
  });
  handle('googleClient',async () => {
    const answer = await dialog.showOpenDialog(window,{properties:['openFile'],filters:[{name:'Google Desktop OAuth JSON',extensions:['json']}]});
    if (answer.canceled) return integrationStatus();
    const data = JSON.parse(await fs.readFile(answer.filePaths[0],'utf8')).installed;
    if (!data || !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(data.client_id)) throw Error('Select a Google Desktop OAuth client JSON.');
    await writeCredentials({client:{client_id:data.client_id,client_secret:data.client_secret},refresh:undefined});
    return integrationStatus();
  });
  handle('googleConnect',() => youtube.authorize());
  handle('googleDisconnect',() => {
    exportsById.clear();
    options.youtubeExports = {};
    return writeCredentials({refresh:undefined}).then(persist);
  });
  handle('youtubeSearch',async (query,region,exclude) => services.searchVideos(String(query), (await readCredentials()).key,
    /^[A-Z]{2}$/.test(region) ? region : '', exclude));
  handle('youtubeExport',async ({id,title,ids}) => {
    if (!/^[\w-]{10,80}$/.test(id) || !Array.isArray(ids) || !ids.length || ids.length > 100 || !ids.every(video => services.youtubeId.test(video))) throw Error('Invalid playlist export.');
    if (!exportsById.has(id)) exportsById.set(id,options.youtubeExports?.[id]);
    return youtube.exportList({id,title:String(title).slice(0,150),ids},next => {
      if (!next) return exportsById.get(id);
      exportsById.set(id,next);
      options.youtubeExports = Object.fromEntries(exportsById);
      return persist();
    });
  });
  ai = aiSupport.createAI({configuration:config,readCredentials});
  handle('aiKey',async (provider,key) => {
    let changes;
    try { changes = aiSupport.keyChanges(provider,key); }
    catch (error) { return {ok:false,code:error.code || 'provider'}; }
    try { await writeCredentials(changes); return {ok:true}; }
    catch { return {ok:false,code:'storage'}; }
  });
  handle('aiGenerate',(id,task,input,override) => ai.generate(id,task,input,task === 'test' ? override : undefined));
  handle('aiCancel',id => ai.cancel(id));
  handle('aiDocs',provider => {
    if (Object.hasOwn(aiSupport.providers,provider)) return shell.openExternal(aiSupport.providers[provider].docs);
  });
  handle('open', async () => {
    const selected = await dialog.showOpenDialog(window,{properties:['openFile','multiSelections'],filters:[{name:translated('メディア','Media'),extensions:mediaExtensions}]});
    return register(selected.filePaths);
  });
  handle('drop', (paths, folderOptions) => registerDropped(paths,folderOptions));
  handle('openFolder',async folderOptions => {
    const selected = await dialog.showOpenDialog(window,{properties:['openDirectory']});
    if (selected.canceled) return [];
    return registerFolder(selected.filePaths[0],{
      includeSubfolders:Boolean(folderOptions?.includeSubfolders ?? options.folderIncludeSubfolders ?? false),
      maxFiles:folderOptions?.maxFiles ?? options.folderMaxFiles ?? 2000
    });
  });
  handle('copyNotes', text => clipboard.writeText(String(text).slice(0,500000)));
  handle('readClipboard', async () => {
    const candidates = [];
    const push = value => { const text = String(value || '').trim(); if (text) candidates.push(text); };
    try { push(await clipboard.readText()); } catch {}
    if (typeof clipboard.readBookmark === 'function') {
      try { push((await clipboard.readBookmark())?.url); } catch {}
    }
    for (const format of ['public.url','text/uri-list','text/plain']) {
      try {
        const raw = await clipboard.read(format);
        const decoded = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw || '');
        const line = decoded.split(/\r?\n/).map(s => s.trim()).find(s => s && !s.startsWith('#'));
        if (line) push(line);
      } catch {}
    }
    if (typeof clipboard.readHTML === 'function') {
      try {
        const html = await clipboard.readHTML();
        const href = /href\s*=\s*["'](https?:\/\/[^"']+)["']/i.exec(html || '')?.[1];
        if (href) push(href.replace(/&amp;/g,'&'));
      } catch {}
    }
    if (process.platform === 'linux') {
      try { push(await clipboard.readText('selection')); } catch {}
    }
    const withUrl = candidates.find(item => /https?:\/\/|youtu\.be|youtube\.com/i.test(item));
    return String(withUrl || candidates[0] || '').slice(0,4096);
  });

  handle('browser', () => shell.openExternal(loopback.browserUrl()));
  handle('share', (ids, subtitleIds) => {
    if (!Array.isArray(ids) || !Array.isArray(subtitleIds)) throw Error('Invalid share list.');
    shared = new Set(ids.filter(id => typeof id === 'string' && shareItem(id)));
    const included = new Set(subtitleIds.filter(id => typeof id === 'string' && shared.has(id)));
    for (const [id,item] of files) item.subtitles = included.has(id) ? options.subtitles?.[id] || [] : [];
    loopback.refreshShares();
    lan?.refreshShares();
    return persist();
  });
  handle('interfaces', interfaces);
  handle('lan', async address => {
    lan?.close();
    lan = undefined;
    lanAddress = undefined;
    if (!address) return null;
    if (!interfaces().includes(address)) throw Error('Unknown network interface');
    lan = await start(address);
    lanAddress = address;
    return {url:lan.url,...lan.info(),address:lanAddress,protocol:lan.protocol,fingerprint:lan.fingerprint,trustFingerprint:lan.trustFingerprint};
  });
  handle('devices', () => lan?.devices() || []);
  handle('lanInfo',() => lan ? {...lan.info(),url:lan.url} : null);
  handle('lanRotateCode',() => {
    if (!lan) throw Error('Start LAN sharing first.');
    return lan.rotateCode();
  });
  handle('lanDevice',(id,patch) => {
    if (typeof id !== 'string' || !patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('Invalid device settings.');
    return lan?.configureDevice(id,patch) || false;
  });
  handle('lanCertificateSave',async () => {
    if (!lan?.certificate) throw Error('Start LAN sharing first.');
    const selected = await dialog.showSaveDialog(window,{defaultPath:'Onigiri-Player-LAN.crt',filters:[{name:'TLS certificate',extensions:['crt']}]});
    if (selected.canceled) return '';
    await fs.writeFile(selected.filePath,lan.certificate);
    return selected.filePath;
  });
  handle('permission',(id,allowed) => lan?.permission(id,allowed));
  handle('globalPanicKeys', list => syncGlobalPanicShortcuts(list));
  handle('state', value => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      playback = { ...value, updatedAt: Date.now() };
      updateTrayMenu();
      loopback?.notifyState?.();
      lan?.notifyState?.();
    }
  });
  handle('fullscreen', enabled => { if (typeof enabled === 'boolean') window.setFullScreen(enabled); });
  handle('mini', (flag,opts = {}) => {
    if (flag && !oldBounds) {
      oldBounds = window.getBounds();
      window.setMinimumSize(380,150);
      window.setSize(560,190);
    } else if (!flag && oldBounds) {
      window.setBounds(oldBounds);
      window.setMinimumSize(620,580);
      oldBounds = null;
    }
    const onTop = flag ? (opts.alwaysOnTop !== undefined ? Boolean(opts.alwaysOnTop) : Boolean(options.miniAlwaysOnTop !== false)) : false;
    window.setAlwaysOnTop(onTop);
    const opacity = flag ? Math.min(1,Math.max(.4,Number(opts.opacity ?? options.miniOpacity ?? 1) || 1)) : 1;
    if (typeof window.setOpacity === 'function') window.setOpacity(opacity);
  });
  handle('windowOptions', ({alwaysOnTop,opacity} = {}) => {
    if (typeof alwaysOnTop === 'boolean') window.setAlwaysOnTop(alwaysOnTop);
    if (typeof opacity === 'number' && Number.isFinite(opacity) && typeof window.setOpacity === 'function') {
      window.setOpacity(Math.min(1,Math.max(.4,opacity)));
    }
  });
  handle('awake', flag => {
    if (flag && blocker === undefined) blocker = powerSaveBlocker.start('prevent-app-suspension');
    if (!flag && blocker !== undefined) { powerSaveBlocker.stop(blocker); blocker = undefined; }
  });
  handle('youtubePlaylist',id => {
    if (/^[\w-]{10,160}$/.test(id)) return shell.openExternal('https://www.youtube.com/playlist?list='+id);
  });
  handle('youtube', id => {
    if (/^[\w-]{11}$/.test(id)) return shell.openExternal('https://www.youtube.com/watch?v=' + id);
  });
  handle('resolveUrl', url => services.resolveShortUrl(String(url || '').slice(0,2048)));
  handle('dlnaDiscover', () => dlna.discover());
  handle('dlnaBrowse', ({controlUrl, objectId} = {}) => dlna.browse({controlUrl, objectId}));
  handle('dlnaAdd', payload => registerDlnaItems(payload));
  handle('smbMounts', () => smb.listMountedSmb());
  handle('smbConnect', payload => connectSmbAndRegister(payload));
  handle('smbBrowse', ({rootPath, dirPath} = {}) => smb.browseSmbDirectory({rootPath, dirPath, extensions: mediaExtensions}));
  handle('smbAdd', payload => registerSmbSelection(payload));
  handle('systemInfo', async () => {
    const cpus = os.cpus() || [];
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const sysMem = typeof process.getSystemMemoryInfo === 'function' ? process.getSystemMemoryInfo() : null;
    const gpuInfo = await app.getGPUInfo('basic').catch(() => null);
    const gpuFeatures = typeof app.getGPUFeatureStatus === 'function' ? app.getGPUFeatureStatus() : null;
    const disk = typeof fs.statfs === 'function' ? await fs.statfs(dir).catch(() => null) : null;
    const primary = screen.getPrimaryDisplay();
    const displays = screen.getAllDisplays();
    const metrics = typeof app.getAppMetrics === 'function' ? app.getAppMetrics() : [];
    const appRssBytes = metrics.reduce((sum, m) => sum + ((m.memory?.workingSetSize || 0) * 1024), 0) || process.memoryUsage().rss;
    const cpuUsage = typeof process.getCPUUsage === 'function' ? process.getCPUUsage() : null;
    const diskTotal = disk ? disk.bsize * disk.blocks : 0;
    const diskAvail = disk ? disk.bsize * disk.bavail : 0;
    const diskUsed = disk ? Math.max(0, diskTotal - disk.bsize * disk.bfree) : 0;
    return {
      os: { platform: process.platform, type: os.type(), release: os.release(), arch: process.arch, uptimeSec: os.uptime() },
      versions: { app: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },
      cpu: { model: cpus[0]?.model || '', cores: cpus.length, speedMhz: cpus[0]?.speed || 0, loadAvg: os.loadavg(), appPercent: cpuUsage?.percentCPUUsage ?? null },
      memory: { totalBytes: totalMem, freeBytes: freeMem, usedBytes: Math.max(0, totalMem - freeMem), swapTotalBytes: (sysMem?.swapTotal || 0) * 1024, swapFreeBytes: (sysMem?.swapFree || 0) * 1024, appBytes: appRssBytes },
      gpu: { devices: gpuInfo?.gpuDevice || [], features: gpuFeatures },
      storage: disk ? { path: path.parse(dir).root || dir, totalBytes: diskTotal, usedBytes: diskUsed, availBytes: diskAvail } : null,
      display: { width: primary?.size?.width || 0, height: primary?.size?.height || 0, scaleFactor: primary?.scaleFactor || 1, count: displays.length }
    };
  });
  setMenu();
  syncWatchFolders();
  ensureTray(Boolean(options.trayOnClose));
  if (Array.isArray(options.watchFolders) && options.watchFolders.length && !smokeDirectory) {
    Promise.all(options.watchFolders.map(dir => registerFolder(dir,{includeSubfolders:true,maxFiles:2000}).catch(() => {}))).then(() => refreshMissingStatus()).catch(() => {});
  }
  let smokeInfo;
  if (smokeDirectory && process.env.ONIGIRI_SETTINGS_SMOKE !== '1') {
    const [item,video] = await register([process.env.ONIGIRI_SMOKE_FILE,process.env.ONIGIRI_SMOKE_VIDEO].filter(Boolean));
    options = {queue:[item.id,item.id],index:0,language:options.language};
    shared.add(item.id);
    if (video) {
      options.integrations = {convert:true};
      shared.add(video.id);
      files.get(video.id).subtitles = [{name:'日本語',cues:[{startTime:0,endTime:8,text:'テスト字幕'}]}];
      const address = interfaces()[0];
      if (address) {
        lan = await start(address,'https');
        smokeInfo = {url:lan.url,code:lan.code,fingerprint:lan.fingerprint,video:video.id,permission:lan.permission,devices:lan.devices};
      }
    }
  }
  await createWindow();
  if (!smokeDirectory) {
    syncGlobalPanicShortcuts(options.globalPanicKeys);
    if (options.globalMediaKeys) syncGlobalMediaKeys(true);
  }
  if (smokeDirectory) {
    if (process.env.ONIGIRI_SETTINGS_SMOKE === '1') {
      await require('../scripts/smoke-settings.cjs')({window});
      if (process.env.ONIGIRI_SMOKE_VIDEO) {
        const copy = path.join(smokeDirectory,'second-video.mp4');
        await fs.copyFile(process.env.ONIGIRI_SMOKE_VIDEO,copy);
        const testFiles = await register([process.env.ONIGIRI_SMOKE_VIDEO,copy]);
        shared = new Set(testFiles.map(item => item.id));
        const address = interfaces()[0];
        if (!address) throw Error('HTTPS smoke requires a LAN IPv4 interface.');
        const server = await start(address,'https');
        lan = server; lanAddress = address;
        try { await require('../scripts/smoke-lan.cjs')({server,window,address}); }
        finally { server.close(); lan = undefined; lanAddress = undefined; }
      }
    }
    else await require('./smoke.cjs')({window,settings,smokeInfo,browserUrl:loopback.browserUrl,sleepBlocked:() => blocker !== undefined});
    await writes;
    app.quit();
  }
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow().catch(console.error);
    else if (window && !window.isDestroyed()) { window.show(); window.focus(); }
  });
}).catch(error => { console.error(error); app.exit(1); });
app.on('window-all-closed', () => { if (!options.trayOnClose || isQuitting) app.quit(); });
app.on('before-quit', () => {
  isQuitting = true;
  try { globalShortcut?.unregisterAll?.(); } catch {}
  for (const watcher of folderWatchers.values()) { try { watcher.close(); } catch {} }
  folderWatchers.clear();
  if (tray) { tray.destroy(); tray = undefined; }
  loopback?.close(); lan?.close();
  tts.cancelAll();
  transcript?.abort();
  ai?.close();
  converter?.abort();
  if (conversionDir) { try { require('node:fs').rmSync(conversionDir,{recursive:true,force:true}); } catch (error) { console.error(error.message); } }
});
