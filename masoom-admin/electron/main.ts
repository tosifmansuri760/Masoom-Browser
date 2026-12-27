import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import { startSilentLocalFallbackServer } from './localServer';

let localServer: ReturnType<typeof startSilentLocalFallbackServer> = null;

function createAdminWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Masoom Admin Control Center',
    backgroundColor: '#141517',
    icon: path.join(__dirname, '../resources/admin-icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  localServer = startSilentLocalFallbackServer(4782, app.getPath('userData'));
  createAdminWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createAdminWindow();
    }
  });
});

app.on('before-quit', () => {
  localServer?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
