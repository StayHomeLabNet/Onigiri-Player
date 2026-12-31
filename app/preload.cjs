const {contextBridge,ipcRenderer,webUtils} = require('electron');
const api = {platform:process.platform};
api.lanInfo = () => ipcRenderer.invoke('lanInfo');
api.lanRotateCode = () => ipcRenderer.invoke('lanRotateCode');
api.lanDevice = (id,patch) => ipcRenderer.invoke('lanDevice',id,patch);
api.playlistMatch = entries => ipcRenderer.invoke('playlistMatch',entries);
api.playlistExport = ids => ipcRenderer.invoke('playlistExport',ids);
api.lanCertificateSave = () => ipcRenderer.invoke('lanCertificateSave');
api.ttsInstall = (id,pythonPath) => ipcRenderer.invoke('ttsInstall',id,pythonPath);
api.ttsInstallCancel = () => ipcRenderer.invoke('ttsInstallCancel');
api.onTtsInstallProgress = callback => {
  const listener = (_event,value) => callback(value);
  ipcRenderer.on('ttsInstallProgress',listener);
  return () => ipcRenderer.removeListener('ttsInstallProgress',listener);
};
api.onTtsCacheProgress = callback => {
  const listener = (_event,value) => callback(value);
  ipcRenderer.on('ttsCacheProgress',listener);
  return () => ipcRenderer.removeListener('ttsCacheProgress',listener);
};
api.clearPersonalCredentials = scope => ipcRenderer.invoke('clearPersonalCredentials',scope);
for (const name of ['initial','persist','files','pruneMissing','relocateFile','watchFolderAdd','watchFolderRemove','watchFolderScan','exportClip','removeFile','clearLibrary','open','openFolder','copyNotes','readClipboard','browser','share','interfaces','lan','devices','permission','globalPanicKeys','state','fullscreen','mini','windowOptions','awake','youtube','youtubePlaylist','resolveUrl','dlnaDiscover','dlnaBrowse','dlnaAdd','smbMounts','smbConnect','smbBrowse','smbAdd','inspect','extract','transcribe','cancelTranscript','sidecarSubtitles','updateCheck','updateInfo','updateInstall','updateSave','updateOpenRelease','openManual','integrationStatus','youtubeKey','youtubeSetup','mediaToolDetect','mediaToolStatus','mediaToolSetup','mediaToolPick','ttsDiagnose','ttsPythonDetect','ttsPythonSetup','ttsDetect','ttsTest','ttsSpeak','ttsCacheList','ttsCacheRead','ttsCacheDelete','ttsCacheClear','ttsCachePrepare','ttsCacheProgress','ttsCacheRegenerate','ttsKey','ttsSetup','ttsPick','googleClient','googleConnect','googleDisconnect','youtubeSearch','youtubeExport','aiDiscover','aiModels','aiGenerate','aiCancel','aiKey','aiDocs','systemInfo']) {
  api[name] = (...args) => ipcRenderer.invoke(name,...args);
}
let droppedPaths = [];
window.addEventListener('drop',event => {
  droppedPaths = Array.from(event.dataTransfer?.files || [],file => webUtils.getPathForFile(file)).filter(Boolean);
},true);
api.drop = folderOptions => {
  const paths = droppedPaths;
  droppedPaths = [];
  return ipcRenderer.invoke('drop',paths,folderOptions);
};
api.onMenu = callback => ipcRenderer.on('menu',(_event,value) => callback(value));
api.onControl = callback => ipcRenderer.on('control',(_event,value) => callback(value));
api.onFullscreen = callback => ipcRenderer.on('fullscreen',(_event,value) => callback(value));
api.onPanicToggle = callback => {
  const listener = () => callback();
  ipcRenderer.on('panicToggle',listener);
  return () => ipcRenderer.removeListener('panicToggle',listener);
};
api.onLibraryUpdated = callback => {
  const listener = (_event,value) => callback(value);
  ipcRenderer.on('libraryUpdated',listener);
  return () => ipcRenderer.removeListener('libraryUpdated',listener);
};
api.onUpdateProgress = callback => {
  const listener = (_event,value) => callback(value);
  ipcRenderer.on('updateProgress',listener);
  return () => ipcRenderer.removeListener('updateProgress',listener);
};
contextBridge.exposeInMainWorld('onigiri',api);
