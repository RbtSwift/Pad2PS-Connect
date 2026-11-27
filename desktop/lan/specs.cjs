'use strict';

/**
 * Leitura real das especificações do host (sem dados fictícios).
 * Linux: /proc, /sys, lspci, df/statfs. Windows: PowerShell + Win32_*.
 * Android usa o plugin Capacitor equivalente.
 */

const os = require('os');
const fs = require('fs');
const path = require('path');
const {execFile} = require('child_process');

function run(command, args, timeout = 2500) {
  return new Promise((resolve) => {
    try {
      execFile(command, args, {timeout}, (error, stdout) => {
        resolve(error ? '' : String(stdout || ''));
      });
    } catch {
      resolve('');
    }
  });
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 100 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function readFileSafe(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
}

function distroName() {
  const osRelease = readFileSafe('/etc/os-release');
  const match = osRelease.match(/^PRETTY_NAME="?([^"\n]+)"?/m);
  if (match) return match[1];
  const fedora = readFileSafe('/etc/fedora-release');
  if (fedora) return fedora;
  return `${os.type()} ${os.release()}`;
}

function linuxBattery() {
  const root = '/sys/class/power_supply';
  try {
    for (const name of fs.readdirSync(root)) {
      if (!/^BAT/i.test(name)) continue;
      const capacity = parseInt(readFileSafe(path.join(root, name, 'capacity')), 10);
      if (Number.isNaN(capacity)) continue;
      const status = readFileSafe(path.join(root, name, 'status')).toLowerCase();
      return {percentage: capacity, charging: status === 'charging' || status === 'full'};
    }
  } catch {
    // sem bateria (desktop)
  }
  return {percentage: null, charging: false};
}

async function windowsBattery() {
  const script =
    'Get-CimInstance Win32_Battery | Select-Object -First 1 EstimatedChargeRemaining,BatteryStatus | ConvertTo-Json -Compress';
  const raw = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], 3000);
  try {
    const parsed = JSON.parse(raw.trim() || '{}');
    const percentage = Number(parsed.EstimatedChargeRemaining);
    return {
      percentage: Number.isFinite(percentage) && percentage >= 0 ? percentage : null,
      charging: Number(parsed.BatteryStatus) === 2,
    };
  } catch {
    return {percentage: null, charging: false};
  }
}

async function readBattery() {
  if (process.platform === 'linux') return linuxBattery();
  if (process.platform === 'win32') return windowsBattery();
  return {percentage: null, charging: false};
}

function platformLabel() {
  if (process.platform === 'linux') return distroName();
  if (process.platform === 'win32') return `Windows ${os.release()}`;
  if (process.platform === 'darwin') return `macOS ${os.release()}`;
  return `${os.type()} ${os.release()}`;
}

function kindForPlatform() {
  if (process.platform === 'win32') return 'laptop';
  return 'desktop';
}

async function linuxGpu() {
  const lspci = await run('lspci', []);
  const lines = lspci
    .split('\n')
    .filter((line) => /vga|3d controller|display controller/i.test(line))
    .map((line) => line.replace(/^[0-9a-f:.]+\s+/i, '').trim());
  if (lines.length > 0) return lines.join(' + ');

  try {
    const cards = fs
      .readdirSync('/sys/class/drm')
      .filter((entry) => /^card\d+$/.test(entry))
      .map((entry) => readFileSafe(path.join('/sys/class/drm', entry, 'device', 'uevent')))
      .join(' ')
      .trim();
    if (cards) return cards.split('\n').find((line) => line.startsWith('DRIVER=')) || null;
  } catch {
    // ignore
  }
  return null;
}

async function windowsGpu() {
  const script =
    'Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name | ConvertTo-Json -Compress';
  const raw = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], 3000);
  try {
    const parsed = JSON.parse(raw.trim() || '[]');
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list.filter(Boolean).join(' + ') || null;
  } catch {
    return null;
  }
}

async function windowsBoard() {
  const script =
    'Get-CimInstance Win32_BaseBoard | Select-Object Manufacturer,Product | ConvertTo-Json -Compress';
  const raw = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], 3000);
  try {
    const parsed = JSON.parse(raw.trim() || '{}');
    const parts = [parsed.Manufacturer, parsed.Product].filter(Boolean);
    return parts.length ? parts.join(' ') : null;
  } catch {
    return null;
  }
}

async function windowsStorage() {
  const script =
    'Get-CimInstance Win32_LogicalDisk -Filter "DeviceID=\'C:\'" | Select-Object Size,FreeSpace | ConvertTo-Json -Compress';
  const raw = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], 3000);
  try {
    const parsed = JSON.parse(raw.trim() || '{}');
    const total = Number(parsed.Size);
    const free = Number(parsed.FreeSpace);
    if (!Number.isFinite(total)) return null;
    return `${formatBytes(total)} (${formatBytes(free)} livres)`;
  } catch {
    return null;
  }
}

function linuxStorage() {
  try {
    const stats = fs.statfsSync(os.homedir());
    const total = stats.blocks * stats.bsize;
    const free = stats.bavail * stats.bsize;
    return `${formatBytes(total)} (${formatBytes(free)} livres)`;
  } catch {
    return null;
  }
}

function linuxBoard() {
  const vendor = readFileSafe('/sys/class/dmi/id/sys_vendor');
  const product = readFileSafe('/sys/class/dmi/id/product_name');
  const board = readFileSafe('/sys/class/dmi/id/board_name');
  const parts = [vendor, product, board].filter(Boolean);
  return parts.length ? [...new Set(parts)].join(' · ') : null;
}

function displayFromInfo(displayInfo) {
  if (!displayInfo || !displayInfo.width || !displayInfo.height) return null;
  const scale = Number(displayInfo.scaleFactor) || 1;
  return `${Math.round(displayInfo.width * scale)}x${Math.round(displayInfo.height * scale)} @ ${scale}x`;
}

/**
 * @param {{deviceName?: string, deviceType?: 'pc'|'mobile', display?: {width:number,height:number,scaleFactor:number}}} options
 */
async function getLocalSpecs(options = {}) {
  const cpu = os.cpus();
  const processorModel = (cpu[0] && cpu[0].model ? cpu[0].model : '').replace(/\s+/g, ' ').trim();
  const processor = processorModel
    ? `${processorModel} (${cpu.length} núcleos · ${os.arch()})`
    : `${os.arch()} (${cpu.length} núcleos)`;

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const memory = `${formatBytes(totalMem)} (${formatBytes(freeMem)} livres)`;

  let gpu = null;
  let board = null;
  let storage = null;

  if (process.platform === 'win32') {
    gpu = await windowsGpu();
    board = await windowsBoard();
    storage = await windowsStorage();
  } else if (process.platform === 'linux') {
    gpu = await linuxGpu();
    board = linuxBoard();
    storage = linuxStorage();
  } else {
    storage = linuxStorage();
  }

  const specs = {
    deviceId: 'local-host',
    deviceName: options.deviceName || os.hostname() || 'Pad2PS Connect',
    deviceType: options.deviceType === 'mobile' ? 'mobile' : 'pc',
    source: 'local',
    collectedAt: new Date().toISOString(),
    pc: {
      osAndArch: `${platformLabel()} · ${os.release()} · ${os.arch()}`,
      processor,
      memoryRam: memory,
      graphicsGpu: gpu,
      storage,
      motherboardOrModel: board,
      displayResolution: displayFromInfo(options.display),
    },
  };
  return specs;
}

module.exports = {
  getLocalSpecs,
  readBattery,
  platformLabel,
  kindForPlatform,
  formatBytes,
};
