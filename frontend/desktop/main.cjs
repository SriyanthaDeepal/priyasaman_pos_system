const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const { listPrinters, printReceipt } = require("./receipt-printer.cjs");

const origin = "http://127.0.0.1:4173";
let mainWindow;
let previewServer;
let allowClose = false;

function trustedWindow(event) {
  const win = mainWindow;
  if (!win || win.isDestroyed() || event.sender !== win.webContents ||
      event.senderFrame !== win.webContents.mainFrame ||
      new URL(event.senderFrame.url).origin !== origin) {
    throw new Error("Unauthorized desktop window request");
  }
  return win;
}

ipcMain.handle("pos-window:minimize", event => trustedWindow(event).minimize());
ipcMain.handle("pos-window:fullscreen", event => {
  const win = trustedWindow(event);
  win.setFullScreen(!win.isFullScreen());
});
ipcMain.handle("pos-window:is-fullscreen", event => trustedWindow(event).isFullScreen());
ipcMain.handle("pos-window:close", event => trustedWindow(event).close());
ipcMain.handle("pos-window:confirm-close", event => {
  const win = trustedWindow(event);
  allowClose = true;
  win.close();
});

ipcMain.handle("pos-printer:list", event => listPrinters(trustedWindow(event)));
ipcMain.handle("pos-printer:receipt", (event, job) => printReceipt(trustedWindow(event), job));

async function start() {
  const { preview } = await import("vite");
  previewServer = await preview({
    root: path.resolve(__dirname, ".."),
    preview: { host: "127.0.0.1", port: 4173, strictPort: true },
  });
  const win = mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    fullscreen: true,
    autoHideMenuBar: true,
    show: false,
    title: "Priyasaman POS",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== origin) event.preventDefault();
  });
  const updateFullscreen = () => {
    if (!win.isDestroyed()) win.webContents.send("pos-window:fullscreen-changed", win.isFullScreen());
  };
  win.on("enter-full-screen", updateFullscreen);
  win.on("leave-full-screen", () => {
    // Keep the borderless window maximized when returning to the desktop work area.
    if (!win.isMaximized() && !win.isMinimized()) win.maximize();
    updateFullscreen();
  });
  win.on("close", event => {
    if (allowClose) return;
    event.preventDefault();
    win.webContents.send("pos-window:close-requested");
  });
  win.on("closed", () => { mainWindow = undefined; });
  win.once("ready-to-show", () => win.show());
  await win.loadURL(origin);
}

app.whenReady().then(start).catch(error => {
  console.error("Unable to start Priyasaman POS:", error);
  allowClose = true;
  app.quit();
});
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => previewServer?.httpServer.close());
