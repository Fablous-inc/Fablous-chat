const { app, BrowserWindow } = require('electron');

// Set APP_ENV during build, or default to production
const isDev = process.env.APP_ENV === 'dev';

const APP_URL = isDev
  ? 'https://dev.seen-1s4.pages.dev'  // Your Cloudflare Pages Preview / Dev Branch
  : 'https://seen-1s4.pages.dev';      // Your Cloudflare Pages Production Branch

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    title: isDev ? "Seen Chat (Dev Build)" : "Seen Chat",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  win.loadURL(APP_URL);
}

app.whenReady().then(createWindow);