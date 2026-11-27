'use strict';

/**
 * Processo principal do Pad2PS Connect (Desktop Linux/Windows).
 *
 * Sobe a camada de rede local (`desktop/lan`) e expõe via IPC para a interface React.
 * Também injeta no serviço os efeitos que dependem do Electron: notificação nativa,
 * clipboard real, abertura de URL no navegador padrão e abertura do Launcher.
 */

const {
  app,
  BrowserWindow,
  ipcMain,
  clipboard,
  shell,
  screen,
  session,
  desktopCapturer,
  Notification,
} = require('electron');
const fs = require('fs');
const path = require('path');
const {LanService} = require('./lan/service.cjs');

let mainWindow = null;
let service = null;
let clipboardTimer = null;
let lastClipboardText = '';
/** Fonte escolhida na UI para o espelhamento de tela (getDisplayMedia). */
let captureSourceId = '';

function downloadsFolder() {
  return path.join(app.getPath('downloads'), 'Pad2PS Connect');
}

function sendToRenderer(event) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('pad2ps:event', event);
  }
}

function notify(title, body) {
  try {
    if (Notification.isSupported()) new Notification({title, body}).show();
  } catch {
    // Notificações podem estar bloqueadas pelo ambiente desktop.
  }
}

/** Traz a janela para o primeiro plano (modal de pareamento recebido). */
function focusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.flashFrame(true);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.flashFrame(false);
    }, 6000);
  } catch {
    // Ambiente sem foco disponível.
  }
}

/** Grava relatórios (.txt/.pdf) recebidos da interface em Downloads/Pad2PS Connect. */
function saveReport(payload) {
  const name = String((payload && payload.name) || 'relatorio.txt').replace(/[\\/:*?"<>|]/g, '_');
  const data = Buffer.from(String((payload && payload.dataBase64) || ''), 'base64');
  const folder = downloadsFolder();
  fs.mkdirSync(folder, {recursive: true});
  const destination = path.join(folder, name);
  fs.writeFileSync(destination, data);
  return {ok: true, path: destination};
}

/** Abre o Pad2PS Launcher instalado (RPM em /opt) ou a release oficial. */
function openLauncher() {
  const candidates = [
    '/opt/Pad2PS Launcher/pad2ps-launcher',
    '/usr/lib/pad2ps-launcher/pad2ps-launcher',
    '/usr/bin/pad2ps-launcher',
  ];
  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (found) {
    void shell.openPath(found).catch(() => undefined);
    return;
  }
  void shell.openExternal('https://github.com/RbtSwift/Pad2PS-Launcher/releases/latest').catch(() => undefined);
}

function createService() {
  service = new LanService({
    userDataDir: app.getPath('userData'),
    downloadsDir: downloadsFolder(),
    host: {
      notify,
      readClipboard: () => clipboard.readText(),
      writeClipboard: (text) => {
        const value = String(text || '');
        clipboard.writeText(value);
        lastClipboardText = value;
      },
      openUrl: (url) => {
        if (/^https?:\/\//i.test(String(url || ''))) {
          void shell.openExternal(url).catch(() => undefined);
        }
      },
      openLauncher,
    },
  });

  service.on('event', (event) => {
    switch (event.type) {
      case 'file:received':
        notify('Pad2PS Connect', `Arquivo recebido: ${event.name}`);
        break;
      case 'pairing:incoming': {
        const code = event.code || (event.device && event.device.pin) || '';
        notify(
          'Solicitação de pareamento',
          `Dispositivo ${event.device ? event.device.name : ''} deseja parear — Código: ${
            code || 'aguardando'
          }`
        );
        focusWindow();
        break;
      }
      case 'module:blocked':
        break;
      default:
        break;
    }
    sendToRenderer(event);
  });

  clipboardTimer = setInterval(() => {
    if (!service || !service.clipboardSyncEnabled || !service.hasReadySessions()) return;
    if (!service.isModuleEnabled('clipboard')) return;
    const text = clipboard.readText();
    if (text && text !== lastClipboardText) {
      lastClipboardText = text;
      service.broadcastClipboard(text);
      sendToRenderer({type: 'clipboard', text});
    }
  }, 1500);
  if (clipboardTimer.unref) clipboardTimer.unref();
}

const handlers = {
  'lan:start': (options) => service.start(options || {}),
  'lan:stop': () => service.stop(),
  'lan:scan': (options) => service.scan((options && options.timeoutMs) || 3000),
  'lan:getState': () => service.getState(),
  'lan:pair': (options) => service.pair(options || {}),
  'lan:acceptPairing': (options) => service.acceptPairing(options || {}),
  'lan:localEndpoint': () => service.localEndpoint(),
  'lan:rejectPairing': (options) => service.rejectPairing(options || {}),
  'lan:unpair': (options) => service.unpair(options || {}),
  'lan:ping': (options) => service.ping(options || {}),
  'lan:ring': (options) => service.ring(options || {}),
  'lan:stopRing': () => service.stopRing(),
  'lan:sendFiles': (options) => service.sendFiles(options || {}),
  'lan:sendText': (options) => service.sendText(options || {}),
  'lan:getLocalSpecs': () => service.getLocalSpecs(),
  'lan:requestRemoteSpecs': (options) => service.requestRemoteSpecs(options || {}),
  'lan:startClipboardSync': (options) => service.setClipboardSync(Boolean(options && options.enabled)),
  'lan:writeClipboard': (options) => {
    const text = String((options && options.text) || '');
    clipboard.writeText(text);
    lastClipboardText = text;
    return {ok: true};
  },
  'lan:openDownloads': () => shell.openPath(downloadsFolder()),
  'lan:saveReport': (options) => saveReport(options || {}),
  'lan:getModules': () => service.getModules(),
  'lan:setModules': (options) => service.setModules((options && options.modules) || options || {}),
  'lan:getAutomations': () => service.getAutomations(),
  'lan:setAutomations': (options) => service.setAutomations((options && options.rules) || []),
  'lan:getCommands': () => service.getCommands(),
  'lan:setCommands': (options) => service.setCommands((options && options.commands) || []),
  'lan:mediaState': () => service.mediaState(),
  'lan:moduleAction': (options) => service.moduleAction(options || {}),
  'lan:streamControl': (options) => service.streamControl(options || {}),
  'lan:selectCaptureSource': (options) => {
    captureSourceId = String((options && options.sourceId) || '');
    return {ok: true, sourceId: captureSourceId};
  },
  'lan:desktopSources': async () => {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: {width: 320, height: 180},
      fetchWindowIcons: true,
    });
    return sources.map((source) => ({
      id: source.id,
      name: source.name,
      displayId: source.display_id || '',
      thumbnail: source.thumbnail && !source.thumbnail.isEmpty() ? source.thumbnail.toDataURL() : '',
    }));
  },
  'lan:localPowerInfo': () => service.localPowerInfo(),
  'lan:sendRichAction': (options) => service.sendRichAction(options || {}),
};

function registerIpc() {
  Object.entries(handlers).forEach(([channel, handler]) => {
    ipcMain.handle(channel, async (_event, payload) => handler(payload));
  });
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  if (service) {
    service.setDisplay({
      width: display.size.width,
      height: display.size.height,
      scaleFactor: display.scaleFactor,
    });
  }

  mainWindow = new BrowserWindow({
    title: 'Pad2PS Connect',
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 520,
    autoHideMenuBar: true,
    backgroundColor: '#09090B',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'electron-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({url}) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url).catch(() => undefined);
    return {action: 'deny'};
  });

  mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // Captura de tela via PipeWire ScreenCast portal (Wayland) ou X11.
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({types: ['screen', 'window']});
      const chosen =
        sources.find((source) => source.id === captureSourceId) ||
        sources.find((source) => source.id.startsWith('screen')) ||
        sources[0];
      if (!chosen) {
        callback({});
        return;
      }
      callback({video: chosen});
    } catch {
      callback({});
    }
  });

  registerIpc();
  createService();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  clearInterval(clipboardTimer);
  clipboardTimer = null;
  if (service) void service.stop().catch(() => undefined);
});
