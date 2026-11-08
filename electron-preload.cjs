const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopEmail", {
  getSettings: () => ipcRenderer.invoke("email-settings:get"),
  saveSettings: (settings) => ipcRenderer.invoke("email-settings:save", settings),
  testSettings: (settings) => ipcRenderer.invoke("email-settings:test", settings),
});
