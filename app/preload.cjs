const {contextBridge,ipcRenderer,webUtils} = require('electron');
const api = {};
for (const name of ['initial','persist','open','openFolder','copyNotes','browser','share','interfaces','lan','devices','permission','state','mini','awake','youtube','youtubePlaylist','inspect','extract','transcribe','cancelTranscript','updateCheck','updateInstall','integrationStatus','youtubeKey','googleClient','googleConnect','googleDisconnect','youtubeSearch','youtubeExport','aiPlan','aiScenes']) {
  api[name] = (...args) => ipcRenderer.invoke(name,...args);
}
api.drop = files => ipcRenderer.invoke('drop',Array.from(files,file => webUtils.getPathForFile(file)).filter(Boolean));
api.onControl = callback => ipcRenderer.on('control',(_event,value) => callback(value));
api.onUpdateProgress = callback => {
  const listener = (_event,value) => callback(value);
  ipcRenderer.on('updateProgress',listener);
  return () => ipcRenderer.removeListener('updateProgress',listener);
};
contextBridge.exposeInMainWorld('onigiri',api);
