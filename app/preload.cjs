const {contextBridge,ipcRenderer,webUtils} = require('electron');
const api = {};
for (const name of ['initial','persist','open','openFolder','copyNotes','browser','share','interfaces','lan','devices','permission','state','fullscreen','mini','awake','youtube','youtubePlaylist','inspect','extract','transcribe','cancelTranscript','updateCheck','updateInstall','integrationStatus','youtubeKey','googleClient','googleConnect','googleDisconnect','youtubeSearch','youtubeExport','aiDiscover','aiModels','aiGenerate','aiCancel','aiKey','aiDocs']) {
  api[name] = (...args) => ipcRenderer.invoke(name,...args);
}
api.drop = files => ipcRenderer.invoke('drop',Array.from(files,file => webUtils.getPathForFile(file)).filter(Boolean));
api.onMenu = callback => ipcRenderer.on('menu',(_event,value) => callback(value));
api.onControl = callback => ipcRenderer.on('control',(_event,value) => callback(value));
api.onFullscreen = callback => ipcRenderer.on('fullscreen',(_event,value) => callback(value));
api.onUpdateProgress = callback => {
  const listener = (_event,value) => callback(value);
  ipcRenderer.on('updateProgress',listener);
  return () => ipcRenderer.removeListener('updateProgress',listener);
};
contextBridge.exposeInMainWorld('onigiri',api);
