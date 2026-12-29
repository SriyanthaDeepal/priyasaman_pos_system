const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("posDesktop", {
  minimize: () => ipcRenderer.invoke("pos-window:minimize"),
  toggleFullscreen: () => ipcRenderer.invoke("pos-window:fullscreen"),
  isFullscreen: () => ipcRenderer.invoke("pos-window:is-fullscreen"),
  requestClose: () => ipcRenderer.invoke("pos-window:close"),
  confirmClose: () => ipcRenderer.invoke("pos-window:confirm-close"),
  onFullscreenChange: callback => subscribe("pos-window:fullscreen-changed", callback),
  onCloseRequested: callback => subscribe("pos-window:close-requested", callback),
});

contextBridge.exposeInMainWorld("posPrinter", {
  list: () => ipcRenderer.invoke("pos-printer:list"),
  printReceipt: job => ipcRenderer.invoke("pos-printer:receipt", job),
});
