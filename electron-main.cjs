const { app, BrowserWindow, dialog } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

let mainWindow;
let server;
let isQuitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      process.env.SQLITE_DB_PATH = path.join(
        process.env.LOCALAPPDATA || app.getPath("userData"),
        "Tour Manager",
        "data.db",
      );

      const serverEntry = path.join(app.getAppPath(), "dist", "server", "node-build.mjs");
      const { startServer } = await import(pathToFileURL(serverEntry).href);
      server = await startServer(0, "127.0.0.1");

      mainWindow = new BrowserWindow({
        width: 1365,
        height: 900,
        minWidth: 900,
        minHeight: 650,
        title: "Tour Manager",
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });

      mainWindow.on("closed", () => {
        mainWindow = null;
      });

      await mainWindow.loadURL(`http://127.0.0.1:${server.port}`);
    } catch (error) {
      dialog.showErrorBox("Tour Manager could not start", error instanceof Error ? error.message : String(error));
      app.quit();
    }
  });

  app.on("before-quit", (event) => {
    if (!server || isQuitting) return;
    event.preventDefault();
    isQuitting = true;
    server.httpServer.close(() => {
      server = null;
      app.quit();
    });
    server.httpServer.closeAllConnections?.();
  });

  app.on("window-all-closed", () => app.quit());
}
