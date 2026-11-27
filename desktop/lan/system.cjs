'use strict';

/**
 * Integração real com o sistema operacional do Desktop.
 *
 * Cada função executa algo no PC (shell, MPRIS, entrada, áudio) e devolve um
 * resultado serializável para virar ACK do módulo correspondente.
 * Em `PAD2PS_CONNECT_DRY_RUN=1` nada é executado de verdade (usado pelos testes).
 */

const {execFile, spawn} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_LINUX = process.platform === 'linux';
const IS_WIN = process.platform === 'win32';
const DRY_RUN = process.env.PAD2PS_CONNECT_DRY_RUN === '1';

function run(file, args, timeout = 5000) {
  if (DRY_RUN) {
    return Promise.resolve({ok: true, code: 0, stdout: `[dry-run] ${file} ${args.join(' ')}`, stderr: ''});
  }
  return new Promise((resolve) => {
    try {
      execFile(file, args, {timeout, maxBuffer: 4 * 1024 * 1024}, (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error && typeof error.code === 'number' ? error.code : error ? 1 : 0,
          stdout: String(stdout || ''),
          stderr: String(stderr || '') || (error ? String(error.message) : ''),
        });
      });
    } catch (error) {
      resolve({ok: false, code: 1, stdout: '', stderr: error.message});
    }
  });
}

function hasCommand(name) {
  if (DRY_RUN) return true;
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  return dirs.some((dir) => {
    try {
      fs.accessSync(path.join(dir, name), fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

/* ---------------- shell ---------------- */

/**
 * Executa um comando no shell real do sistema.
 * @returns {Promise<{ok:boolean, code:number, stdout:string, stderr:string}>}
 */
async function runCommand(command, timeout = 20000) {
  const cmd = String(command || '').trim();
  if (!cmd) return {ok: false, code: 1, stdout: '', stderr: 'Comando vazio'};
  if (IS_WIN) return run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', cmd], timeout);
  return run('/bin/sh', ['-lc', cmd], timeout);
}

/* ---------------- MPRIS / mídia ---------------- */

function parseNumber(value) {
  const parsed = Number(String(value || '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Estado real do player MPRIS ativo (playerctl). */
async function mediaState() {
  if (!hasCommand('playerctl')) {
    return {ok: false, error: 'playerctl_ausente', status: 'Stopped', title: '', artist: '', album: '', positionSec: 0, durationSec: 0, volume: 0, muted: false, player: ''};
  }
  const format = '{{status}}\t{{title}}\t{{artist}}\t{{album}}\t{{position}}\t{{mpris:length}}\t{{playerName}}';
  const meta = await run('playerctl', ['metadata', '--format', format], 4000);
  const statusResult = await run('playerctl', ['status'], 4000);
  const parts = String(meta.stdout || '').replace(/\n+$/, '').split('\t');
  const [title = '', artist = '', album = '', position = '0', length = '0', player = ''] = parts.slice(1);
  const statusText = String(statusResult.stdout || parts[0] || '').trim() || 'Stopped';
  const volume = await readVolume();
  return {
    ok: meta.ok || statusResult.ok,
    status: statusText,
    playing: /playing/i.test(statusText),
    title,
    artist,
    album,
    positionSec: parseNumber(position) / 1_000_000,
    durationSec: parseNumber(length) / 1_000_000,
    volume: volume.volume,
    muted: volume.muted,
    player,
  };
}

async function readVolume() {
  if (DRY_RUN) return {volume: 75, muted: false};
  if (hasCommand('wpctl')) {
    const result = await run('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@'], 3000);
    const match = String(result.stdout || '').match(/Volume:\s*([0-9.]+)/i);
    if (match) {
      return {volume: Math.round(parseNumber(match[1]) * 100), muted: /\[MUTED\]/i.test(result.stdout)};
    }
  }
  if (hasCommand('pactl')) {
    const result = await run('pactl', ['get-sink-volume', '@DEFAULT_SINK@'], 3000);
    const match = String(result.stdout || '').match(/(\d+)%/);
    const muted = await run('pactl', ['get-sink-mute', '@DEFAULT_SINK@'], 3000);
    return {volume: match ? Number(match[1]) : 0, muted: /yes/i.test(String(muted.stdout || ''))};
  }
  return {volume: 0, muted: false};
}

async function setVolume(percent) {
  const target = Math.max(0, Math.min(150, Number(percent) || 0));
  if (hasCommand('wpctl')) {
    const result = await run('wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', String(target / 100)], 3000);
    return {ok: result.ok, volume: target, stderr: result.stderr};
  }
  if (hasCommand('pactl')) {
    const result = await run('pactl', ['set-sink-volume', '@DEFAULT_SINK@', `${target}%`], 3000);
    return {ok: result.ok, volume: target, stderr: result.stderr};
  }
  return {ok: false, error: 'sem_wpctl_ou_pactl', volume: target};
}

async function setMuted(muted) {
  if (hasCommand('wpctl')) {
    const result = await run('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', muted ? '1' : '0'], 3000);
    return {ok: result.ok, muted: Boolean(muted), stderr: result.stderr};
  }
  if (hasCommand('pactl')) {
    const result = await run('pactl', ['set-sink-mute', '@DEFAULT_SINK@', muted ? '1' : '0'], 3000);
    return {ok: result.ok, muted: Boolean(muted), stderr: result.stderr};
  }
  return {ok: false, error: 'sem_wpctl_ou_pactl', muted: Boolean(muted)};
}

/**
 * Executa um comando MPRIS real.
 * @param {'play'|'pause'|'playpause'|'next'|'prev'|'seek'|'volume'|'mute'} action
 */
async function mediaControl(action, value = 0) {
  const normalized = String(action || '').toLowerCase();
  if (normalized === 'volume') {
    const result = await setVolume(value);
    return {...result, action: 'volume'};
  }
  if (normalized === 'mute') {
    const state = await readVolume();
    const result = await setMuted(!state.muted);
    return {...result, action: 'mute'};
  }

  const map = {
    play: 'play',
    pause: 'pause',
    playpause: 'play-pause',
    'play-pause': 'play-pause',
    toggle: 'play-pause',
    next: 'next',
    prev: 'previous',
    previous: 'previous',
  };
  const playerctlAction = map[normalized];
  if (normalized === 'seek') {
    const seconds = Math.max(0, Number(value) || 0) / (Number(value) > 1000 ? 1_000_000 : 1000);
    if (!hasCommand('playerctl')) return {ok: false, error: 'playerctl_ausente'};
    const result = await run('playerctl', ['position', String(seconds)], 4000);
    return {...result, action: 'seek', positionSec: seconds};
  }
  if (!playerctlAction) {
    return {ok: false, error: `acao_desconhecida:${action}`};
  }
  if (!hasCommand('playerctl')) {
    return {ok: false, error: 'playerctl_ausente'};
  }
  const result = await run('playerctl', [playerctlAction], 4000);
  return {...result, action: playerctlAction};
}

async function pauseMedia() {
  if (!hasCommand('playerctl')) return {ok: false, error: 'playerctl_ausente'};
  const result = await run('playerctl', ['pause'], 4000);
  return {...result, action: 'pause'};
}

/* ---------------- entrada remota ---------------- */

async function typeText(text) {
  const value = String(text || '');
  if (!value) return {ok: false, error: 'texto_vazio'};
  if (IS_LINUX) {
    if (hasCommand('ydotool')) {
      const result = await run('ydotool', ['type', '--delay', '12', value], 10000);
      if (result.ok) return {...result, backend: 'ydotool'};
    }
    if (hasCommand('wtype')) {
      const result = await run('wtype', ['--', value], 10000);
      if (result.ok) return {...result, backend: 'wtype'};
    }
    if (hasCommand('xdotool')) {
      const result = await run('xdotool', ['type', '--clearmodifiers', '--delay', '12', value], 10000);
      return {...result, backend: 'xdotool'};
    }
    return {ok: false, error: 'sem_ydotool_wtype_ou_xdotool', backend: 'none'};
  }
  if (IS_WIN) {
    const escaped = value.replace(/'/g, "''");
    const script = `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${escaped}')`;
    const result = await run('powershell', ['-NoProfile', '-Command', script], 10000);
    return {...result, backend: 'sendkeys'};
  }
  return {ok: false, error: 'plataforma_nao_suportada'};
}

const SHORTCUTS = {
  enter: 'Return',
  esc: 'Escape',
  tab: 'Tab',
  backspace: 'BackSpace',
  space: 'space',
  play: 'space',
  copy: 'ctrl+c',
  paste: 'ctrl+v',
  undo: 'ctrl+z',
  redo: 'ctrl+shift+z',
  save: 'ctrl+s',
  close: 'alt+F4',
  'volume up': 'XF86AudioRaiseVolume',
  'volume down': 'XF86AudioLowerVolume',
  mute: 'XF86AudioMute',
  next: 'XF86AudioNext',
  prev: 'XF86AudioPrev',
  slide_next: 'Page_Down',
  slide_prev: 'Page_Up',
};

async function sendShortcut(action) {
  const raw = String(action || '').toLowerCase();
  const key = Object.keys(SHORTCUTS).find((name) => raw.includes(name));
  if (!key) return {ok: false, error: `atalho_desconhecido:${action}`};
  const combo = SHORTCUTS[key];
  if (IS_LINUX) {
    if (hasCommand('ydotool')) {
      const result = await run('ydotool', ['key', ...combo.split('+').map((k) => `${k}:1`)], 4000);
      if (result.ok) return {...result, combo, backend: 'ydotool'};
    }
    if (hasCommand('xdotool')) {
      const result = await run('xdotool', ['key', '--clearmodifiers', combo], 4000);
      return {...result, combo, backend: 'xdotool'};
    }
    return {ok: false, error: 'sem_ydotool_ou_xdotool', combo};
  }
  if (IS_WIN) {
    const result = await run('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('{${combo}}')`], 4000);
    return {...result, combo, backend: 'sendkeys'};
  }
  return {ok: false, error: 'plataforma_nao_suportada'};
}

/* ---------------- processos (gerenciador de tarefas) ---------------- */

/** Lista processos reais com PID, nome, CPU (%) e RAM (MB). */
async function listProcesses() {
  if (IS_WIN) {
    const script =
      "Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object {$_.Name -ne '_Total' -and $_.Name -ne 'Idle'} | Sort-Object PercentProcessorTime -Descending | Select-Object -First 200 IDProcess,Name,PercentProcessorTime,WorkingSet | ConvertTo-Json -Compress";
    const result = await run('powershell', ['-NoProfile', '-Command', script], 12000);
    if (!result.ok) return {ok: false, error: result.stderr || 'powershell_falhou', processes: []};
    try {
      const parsed = JSON.parse(String(result.stdout || '[]').trim() || '[]');
      const entries = Array.isArray(parsed) ? parsed : [parsed];
      const processes = entries
        .map((item) => ({
          pid: Number(item.IDProcess) || 0,
          name: String(item.Name || '').replace(/#\d+$/, ''),
          cpu: Math.round(Number(item.PercentProcessorTime) || 0),
          mem: Math.round((Number(item.WorkingSet) || 0) / (1024 * 1024)),
        }))
        .filter((item) => item.pid > 0 && item.name);
      return {ok: true, platform: 'windows', processes};
    } catch (error) {
      return {ok: false, error: error.message, processes: []};
    }
  }

  if (!IS_LINUX) return {ok: false, error: 'plataforma_nao_suportada', processes: []};
  const result = await run('ps', ['-eo', 'pid=,pcpu=,rss=,comm='], 8000);
  if (!result.ok) return {ok: false, error: result.stderr || 'ps_falhou', processes: []};
  const processes = [];
  String(result.stdout || '')
    .split('\n')
    .forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const match = trimmed.match(/^(\d+)\s+([\d.,]+)\s+(\d+)\s+(.+)$/);
      if (!match) return;
      processes.push({
        pid: Number(match[1]),
        cpu: Math.round(Number(String(match[2]).replace(',', '.')) || 0),
        mem: Math.round((Number(match[3]) || 0) / 1024),
        name: match[4].trim(),
      });
    });
  processes.sort((a, b) => b.cpu - a.cpu || b.mem - a.mem);
  return {ok: true, platform: 'linux', processes: processes.slice(0, 250)};
}

/** Encerra um processo: SIGTERM (padrão) ou SIGKILL/taskkill /F (forçado). */
async function killProcess(pid, force = false) {
  const target = Number(pid) || 0;
  if (target <= 1) return {ok: false, error: 'pid_invalido'};
  if (DRY_RUN) return {ok: true, pid: target, signal: force ? 'SIGKILL' : 'SIGTERM', backend: 'dry-run'};
  if (IS_WIN) {
    const args = ['/PID', String(target)];
    if (force) args.push('/F');
    const result = await run('taskkill', args, 8000);
    return {ok: result.ok, pid: target, signal: force ? 'taskkill /F' : 'taskkill', stderr: result.stderr};
  }
  try {
    process.kill(target, force ? 'SIGKILL' : 'SIGTERM');
    return {ok: true, pid: target, signal: force ? 'SIGKILL' : 'SIGTERM'};
  } catch (error) {
    return {ok: false, pid: target, error: error.code === 'EPERM' ? 'sem_permissao' : error.message};
  }
}

/* ---------------- rede / Wake-on-LAN ---------------- */

const VIRTUAL_IFACE = /^(docker|veth|virbr|br-|vmnet|vboxnet|tun|tap|zt|tailscale|wg|lo)/i;
const WIFI_IFACE = /^(wl|wlan|wlp|wlo|ath|ra|wifi)/i;

function ipv4ToInt(address) {
  const parts = String(address || '').split('.').map((value) => Number(value) || 0);
  if (parts.length !== 4) return 0;
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function intToIpv4(value) {
  return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.');
}

function readMac(name) {
  if (IS_LINUX) {
    try {
      const mac = fs.readFileSync(`/sys/class/net/${name}/address`, 'utf8').trim();
      return /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(mac) && mac !== '00:00:00:00:00:00' ? mac.toUpperCase() : '';
    } catch {
      return '';
    }
  }
  return '';
}

/** MAC, IP e broadcast da interface ativa (usados no Wake-on-LAN). */
async function networkDetails() {
  const candidates = [];
  const interfaces = os.networkInterfaces();
  Object.entries(interfaces).forEach(([name, entries]) => {
    (entries || []).forEach((entry) => {
      if (!entry || entry.family !== 'IPv4' || entry.internal) return;
      if (VIRTUAL_IFACE.test(name) || String(entry.address).startsWith('169.254.')) return;
      const mask = ipv4ToInt(entry.netmask || '255.255.255.0');
      const broadcast = intToIpv4((ipv4ToInt(entry.address) | (~mask & 0xffffffff)) >>> 0);
      candidates.push({
        interface: name,
        address: entry.address,
        netmask: entry.netmask || '',
        broadcast,
        mac: readMac(name),
        wifi: WIFI_IFACE.test(name),
      });
    });
  });
  const chosen = candidates.find((item) => item.wifi && item.mac) || candidates.find((item) => item.mac) || candidates[0] || null;
  let mac = chosen ? chosen.mac : '';
  if (!mac && IS_WIN) {
    const result = await run('getmac', ['/fo', 'csv', '/nh'], 6000);
    const match = String(result.stdout || '').match(/([0-9A-F]{2}-){5}[0-9A-F]{2}/i);
    if (match) mac = match[0].replace(/-/g, ':').toUpperCase();
  }
  return {
    ok: Boolean(chosen),
    hostname: os.hostname(),
    platform: process.platform,
    interface: chosen ? chosen.interface : '',
    address: chosen ? chosen.address : '',
    netmask: chosen ? chosen.netmask : '',
    broadcast: chosen ? chosen.broadcast : '255.255.255.255',
    mac,
  };
}

/** Envia um Magic Packet UDP (porta 9) para ligar o PC suspenso/desligado. */
async function sendMagicPacket(mac, broadcast) {
  const normalized = String(mac || '').replace(/[^0-9a-f]/gi, '');
  if (!/^[0-9a-f]{12}$/i.test(normalized)) return {ok: false, error: 'mac_invalido'};
  const macBytes = Buffer.from(normalized, 'hex');
  const packet = Buffer.concat([Buffer.alloc(6, 0xff), ...Array.from({length: 16}, () => macBytes)]);
  const target = String(broadcast || '255.255.255.255');
  if (DRY_RUN) return {ok: true, backend: 'dry-run', mac: normalized.toUpperCase(), broadcast: target};
  return new Promise((resolve) => {
    const dgram = require('dgram');
    const socket = dgram.createSocket('udp4');
    const finish = (payload) => {
      try {
        socket.close();
      } catch {
        // ignore
      }
      resolve(payload);
    };
    socket.once('error', (error) => finish({ok: false, error: error.message}));
    try {
      socket.bind(() => {
        socket.setBroadcast(true);
        socket.send(packet, 9, target, (error) => {
          if (error) finish({ok: false, error: error.message});
          else finish({ok: true, mac: normalized.toUpperCase(), broadcast: target, port: 9});
        });
      });
    } catch (error) {
      finish({ok: false, error: error.message});
    }
  });
}

/* ---------------- sessão do PC (bloquear, suspender, desligar) ---------------- */

/** Executa o controle de sessão do PC. `minutes` agenda um desligamento. */
async function sessionControl(action, minutes = 0) {
  const normalized = String(action || '').toLowerCase();
  if (normalized === 'timer') {
    const delay = Math.max(1, Math.min(1440, Math.round(Number(minutes) || 15)));
    if (IS_WIN) {
      const result = await run('shutdown', ['/s', '/t', String(delay * 60)], 6000);
      return {...result, action: 'timer', minutes: delay};
    }
    if (!IS_LINUX) return {ok: false, error: 'plataforma_nao_suportada'};
    const result = await run('shutdown', ['-h', `+${delay}`], 6000);
    return {...result, action: 'timer', minutes: delay};
  }
  if (normalized === 'cancel-timer' || normalized === 'cancel') {
    const result = IS_WIN
      ? await run('shutdown', ['/a'], 6000)
      : IS_LINUX
      ? await run('shutdown', ['-c'], 6000)
      : {ok: false, error: 'plataforma_nao_suportada'};
    return {...result, action: 'cancel-timer'};
  }
  if (normalized === 'lock') {
    const result = IS_WIN
      ? await run('rundll32.exe', ['user32.dll,LockWorkStation'], 6000)
      : IS_LINUX
      ? await run('loginctl', ['lock-session'], 6000)
      : {ok: false, error: 'plataforma_nao_suportada'};
    return {...result, action: 'lock'};
  }
  if (normalized === 'suspend') {
    const result = IS_WIN
      ? await run('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0'], 6000)
      : IS_LINUX
      ? await run('systemctl', ['suspend'], 6000)
      : {ok: false, error: 'plataforma_nao_suportada'};
    return {...result, action: 'suspend'};
  }
  if (normalized === 'reboot') {
    const result = IS_WIN
      ? await run('shutdown', ['/r', '/t', '0'], 6000)
      : IS_LINUX
      ? await run('systemctl', ['reboot'], 6000)
      : {ok: false, error: 'plataforma_nao_suportada'};
    return {...result, action: 'reboot'};
  }
  if (normalized === 'shutdown' || normalized === 'poweroff') {
    const result = IS_WIN
      ? await run('shutdown', ['/s', '/t', '0'], 6000)
      : IS_LINUX
      ? await run('systemctl', ['poweroff'], 6000)
      : {ok: false, error: 'plataforma_nao_suportada'};
    return {...result, action: 'shutdown'};
  }
  return {ok: false, error: `acao_desconhecida:${action}`};
}

/* ---------------- mixer de áudio por aplicativo ---------------- */

/** Converte a saída de `pactl list sink-inputs` em fluxos por aplicativo. */
function parseSinkInputs(text) {
  const streams = [];
  let current = null;
  String(text || '')
    .split('\n')
    .forEach((line) => {
      const header = line.match(/^Sink Input #(\d+)/);
      if (header) {
        if (current) streams.push(current);
        current = {index: Number(header[1]), app: '', media: '', volume: 0, muted: false, sink: ''};
        return;
      }
      if (!current) return;
      const app = line.match(/application\.name = "(.*)"/);
      if (app) current.app = app[1];
      const media = line.match(/media\.name = "(.*)"/);
      if (media) current.media = media[1];
      const volume = line.match(/Volume:.*?(\d+)%/);
      if (volume && !current.volume) current.volume = Number(volume[1]);
      const mute = line.match(/Mute: (yes|no)/);
      if (mute) current.muted = mute[1] === 'yes';
      const sink = line.match(/Sink: (\d+)/);
      if (sink) current.sink = sink[1];
    });
  if (current) streams.push(current);
  return streams.filter((stream) => stream.index > 0);
}

/** Lista os fluxos de reprodução ativos por aplicativo (PipeWire/PulseAudio). */
async function audioStreams() {
  if (IS_WIN) return {ok: false, error: 'windows_audio_sessions_indisponivel', streams: []};
  if (!IS_LINUX) return {ok: false, error: 'plataforma_nao_suportada', streams: []};
  if (!hasCommand('pactl')) return {ok: false, error: 'pactl_ausente', streams: []};
  const result = await run('pactl', ['list', 'sink-inputs'], 6000);
  if (!result.ok) return {ok: false, error: result.stderr || 'pactl_falhou', streams: []};
  return {ok: true, backend: 'pactl', streams: parseSinkInputs(result.stdout)};
}

/** Ajusta volume/mudo de um fluxo específico sem afetar os demais aplicativos. */
async function setAudioStream(index, {volume, muted} = {}) {
  const target = Number(index) || 0;
  if (target <= 0) return {ok: false, error: 'fluxo_invalido'};
  if (IS_WIN) return {ok: false, error: 'windows_audio_sessions_indisponivel'};
  if (!hasCommand('pactl')) return {ok: false, error: 'pactl_ausente'};
  const applied = [];
  if (typeof volume === 'number' && Number.isFinite(volume)) {
    const percent = Math.max(0, Math.min(150, Math.round(volume)));
    const result = await run('pactl', ['set-sink-input-volume', String(target), `${percent}%`], 4000);
    applied.push({volume: percent, ok: result.ok, error: result.stderr});
  }
  if (typeof muted === 'boolean') {
    const result = await run('pactl', ['set-sink-input-mute', String(target), muted ? '1' : '0'], 4000);
    applied.push({muted, ok: result.ok, error: result.stderr});
  }
  if (applied.length === 0) return {ok: false, error: 'nada_a_aplicar'};
  const failed = applied.find((entry) => !entry.ok);
  return {ok: !failed, index: target, applied, error: failed ? failed.error || 'falha_ao_aplicar' : ''};
}

/* ---------------- alarme audível ---------------- */

let alarmProcess = null;
let alarmStopTimer = null;
let alarmWav = '';

/** Gera um WAV de alarme (seno modulado) uma única vez. */
function ensureAlarmWav() {
  if (alarmWav && fs.existsSync(alarmWav)) return alarmWav;
  const sampleRate = 44100;
  const seconds = 2;
  const total = sampleRate * seconds;
  const data = Buffer.alloc(total * 2);
  for (let i = 0; i < total; i += 1) {
    const t = i / sampleRate;
    const envelope = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2 * t);
    const tone = Math.sin(2 * Math.PI * 880 * t) * 0.6 + Math.sin(2 * Math.PI * 1320 * t) * 0.4;
    data.writeInt16LE(Math.round(tone * envelope * 12000), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  alarmWav = path.join(os.tmpdir(), 'pad2ps-connect-alarm.wav');
  fs.writeFileSync(alarmWav, Buffer.concat([header, data]));
  return alarmWav;
}

/** Toca o alarme real no PC (paplay/pw-play/aplay/ffplay) até `stopAlarm`. */
function playAlarm(durationMs = 20000) {
  stopAlarm();
  const seconds = Math.max(1, Math.min(120, Math.round(Number(durationMs) / 1000) || 20));
  if (DRY_RUN) return {ok: true, backend: 'dry-run', seconds};

  const wav = ensureAlarmWav();
  const players = [
    {cmd: 'paplay', args: []},
    {cmd: 'pw-play', args: []},
    {cmd: 'aplay', args: ['-q']},
    {cmd: 'ffplay', args: ['-nodisp', '-autoexit', '-loglevel', 'quiet']},
  ];
  const player = players.find((entry) => hasCommand(entry.cmd));
  if (!player) return {ok: false, error: 'sem_player_de_audio'};

  try {
    alarmProcess = spawn(player.cmd, [...player.args, wav], {stdio: 'ignore'});
    alarmProcess.on('exit', () => {
      alarmProcess = null;
    });
    alarmStopTimer = setTimeout(() => stopAlarm(), seconds * 1000);
    if (alarmStopTimer.unref) alarmStopTimer.unref();
    return {ok: true, backend: player.cmd, seconds};
  } catch (error) {
    return {ok: false, error: error.message};
  }
}

function stopAlarm() {
  clearTimeout(alarmStopTimer);
  alarmStopTimer = null;
  if (alarmProcess) {
    try {
      alarmProcess.kill('SIGTERM');
    } catch {
      // ignore
    }
    alarmProcess = null;
  }
  return {ok: true};
}

module.exports = {
  listProcesses,
  killProcess,
  networkDetails,
  sendMagicPacket,
  sessionControl,
  audioStreams,
  setAudioStream,
  runCommand,
  mediaState,
  mediaControl,
  pauseMedia,
  setVolume,
  setMuted,
  readVolume,
  typeText,
  sendShortcut,
  playAlarm,
  stopAlarm,
  hasCommand,
  SHORTCUTS,
};
