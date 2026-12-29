import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain, net, safeStorage, shell } from 'electron';
import { DATA_CHANGED_CHANNEL, SYNC_PROGRESS_CHANNEL } from '../shared/ipc';
import { AppController } from './app-controller';
import { registerIpc } from './ipc';
import { createMainWindow, isExternalUrlAllowed } from './window';

const SCHEDULER_TICK_MS = 5 * 60_000;

const isDevelopment = !app.isPackaged;
// Switches that relax security for automated tests. A packaged app never honours them.
const isTestRun = isDevelopment && process.env['STREAMLINE_TEST_MODE'] === '1';

if (isDevelopment && process.env['STREAMLINE_USER_DATA']) {
  app.setPath('userData', process.env['STREAMLINE_USER_DATA']);
}
if (isTestRun) {
  app.commandLine.appendSwitch('use-mock-keychain');
}

function broadcast(channel: string, payload?: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(channel, payload);
  }
}

function isTrustedSender(url: string): boolean {
  const devServer = process.env['ELECTRON_RENDERER_URL'];
  if (isDevelopment && devServer) {
    return new URL(url).origin === new URL(devServer).origin;
  }
  return url.split('#')[0] === pathToFileURL(join(import.meta.dirname, '../renderer/index.html')).href;
}

function start(): void {
  const controller = new AppController({
    dataDirectory: app.getPath('userData'),
    version: app.getVersion(),
    encryptor: safeStorage,
    http: {
      // Electron's fetch uses the macOS trust store, so company certificates work.
      fetch: (url, init) => net.fetch(url, init),
      allowInsecureLoopback: isTestRun,
    },
    now: () => Date.now(),
    systemTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    openExternal: async (url) => {
      if (isExternalUrlAllowed(url)) {
        await shell.openExternal(url);
      }
    },
    onSyncProgress: (progress) => broadcast(SYNC_PROGRESS_CHANNEL, progress),
  });

  registerIpc(ipcMain, controller, isTrustedSender);
  createMainWindow(isDevelopment);

  setInterval(() => {
    controller
      .syncIfDue()
      .then((synced) => synced && broadcast(DATA_CHANGED_CHANNEL))
      .catch((error: unknown) => console.error('Scheduled sync failed:', error));
  }, SCHEDULER_TICK_MS);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow(isDevelopment);
    }
  });
  app.on('will-quit', () => controller.close());
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (window?.isMinimized()) {
      window.restore();
    }
    window?.focus();
  });

  app
    .whenReady()
    .then(start)
    .catch((error: unknown) => {
      dialog.showErrorBox('Streamline could not start', error instanceof Error ? error.message : String(error));
      app.quit();
    });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' || isTestRun) {
      app.quit();
    }
  });
}
