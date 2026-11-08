const { app, BrowserWindow, dialog, ipcMain, safeStorage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const nodemailer = require("nodemailer");

let mainWindow;
let server;
let isQuitting = false;

const emailSettingsPath = () => path.join(app.getPath("userData"), "email-settings.json");

function readEmailSettings() {
  const filePath = emailSettingsPath();
  if (!fs.existsSync(filePath)) return null;
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Secure credential storage is unavailable on this PC");
  const settings = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return {
    email: settings.email,
    password: safeStorage.decryptString(Buffer.from(settings.encryptedPassword, "base64")),
  };
}

function validateSettings(settings) {
  const email = typeof settings?.email === "string" ? settings.email.trim() : "";
  const password = typeof settings?.password === "string" ? settings.password.replace(/\s+/g, "") : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid Gmail address");
  if (email.length > 254 || password.length > 256) throw new Error("Email settings are too long");
  return { email, password };
}

function registerEmailSettingsHandlers() {
  const checkRenderer = (event) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("Email settings request was rejected");
  };

  ipcMain.handle("email-settings:get", (event) => {
    checkRenderer(event);
    const settings = readEmailSettings();
    return { configured: Boolean(settings), email: settings?.email || "" };
  });

  ipcMain.handle("email-settings:save", (event, input) => {
    checkRenderer(event);
    const { email, password: inputPassword } = validateSettings(input);
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Secure credential storage is unavailable on this PC");
    const currentSettings = readEmailSettings();
    const password = inputPassword || (currentSettings?.email === email ? currentSettings.password : "");
    if (!password) throw new Error("Enter a Gmail app password");

    const filePath = emailSettingsPath();
    const temporaryPath = `${filePath}.${process.pid}.tmp`;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(temporaryPath, JSON.stringify({ email, encryptedPassword: safeStorage.encryptString(password).toString("base64") }), { mode: 0o600 });
    fs.renameSync(temporaryPath, filePath);
    process.env.GMAIL_USER = email;
    process.env.GMAIL_PASSWORD = password;
    return { success: true, email };
  });

  ipcMain.handle("email-settings:test", async (event, input) => {
    checkRenderer(event);
    const { email, password: inputPassword } = validateSettings(input);
    const currentSettings = readEmailSettings();
    const password = inputPassword || (currentSettings?.email === email ? currentSettings.password : "");
    if (!password) throw new Error("Enter a Gmail app password");
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user: email, pass: password },
    });
    await transporter.verify();
    return { success: true, email };
  });
}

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
      registerEmailSettingsHandlers();
      const emailSettings = readEmailSettings();
      if (emailSettings) {
        process.env.GMAIL_USER = emailSettings.email;
        process.env.GMAIL_PASSWORD = emailSettings.password;
      }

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
          preload: path.join(app.getAppPath(), "electron-preload.cjs"),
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
