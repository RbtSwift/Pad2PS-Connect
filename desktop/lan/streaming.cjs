'use strict';

/**
 * Streaming de mídia do Desktop (Fase 3).
 *
 * - `wirelessAudioSink`: captura o monitor do PipeWire/PulseAudio com `parec`
 *   (ou `pw-record`) e envia PCM 16-bit por UDP para o celular, que reproduz
 *   com AudioTrack. Latência baixa = blocos de 20 ms; estável = 60 ms.
 * - `remoteCameraMic`: cria um source virtual no PipeWire (`module-null-sink`
 *   + `module-remap-source`) para o áudio recebido do celular aparecer como
 *   microfone, e informa se o `v4l2loopback` está disponível para a webcam.
 * - `screenMirror`: o espelhamento usa `desktopCapturer`/WebRTC na UI; aqui
 *   ficam apenas o mapeamento de toque em ponteiro e o status do v4l2loopback.
 */

const dgram = require('dgram');
const fs = require('fs');
const path = require('path');
const {spawn, execFile} = require('child_process');

const AUDIO_PORT = 1717;
const VIRTUAL_SINK = 'pad2ps_mic';
const VIRTUAL_SOURCE = 'pad2ps_mic_source';
const IS_LINUX = process.platform === 'linux';

const QUALITY = {
  low: {chunkMs: 20, sampleRate: 48000, channels: 2, label: 'Baixa latência'},
  stable: {chunkMs: 60, sampleRate: 48000, channels: 2, label: 'Estável'},
};

let capture = null;

function hasCommand(command) {
  const dirs = (process.env.PATH || '').split(path.delimiter);
  return dirs.some((dir) => {
    try {
      fs.accessSync(path.join(dir, command), fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

function run(command, args, timeoutMs = 4000) {
  return new Promise((resolve) => {
    execFile(command, args, {timeout: timeoutMs}, (error, stdout, stderr) => {
      resolve({ok: !error, stdout: String(stdout || ''), stderr: String(stderr || '')});
    });
  });
}

function audioStatus() {
  if (!capture) {
    return {active: false, host: '', port: AUDIO_PORT, bitrateKbps: 0, sentBytes: 0, quality: 'low'};
  }
  const seconds = Math.max(0.5, (Date.now() - capture.startedAt) / 1000);
  return {
    active: true,
    host: capture.host,
    port: capture.port,
    quality: capture.quality,
    sentBytes: capture.bytes,
    bitrateKbps: Math.round((capture.bytes * 8) / seconds / 1000),
    sampleRate: capture.sampleRate,
    channels: capture.channels,
  };
}

function stopAudioCapture() {
  if (!capture) return audioStatus();
  try {
    capture.process.kill('SIGTERM');
  } catch {
    /* processo já encerrado */
  }
  try {
    capture.socket.close();
  } catch {
    /* socket já fechado */
  }
  capture = null;
  return audioStatus();
}

/**
 * Inicia a captura e o envio UDP. Devolve erro explícito quando a plataforma
 * ou o servidor de som não permitem capturar o áudio do sistema.
 */
function startAudioCapture({host, port = AUDIO_PORT, quality = 'low', monitor} = {}) {
  stopAudioCapture();
  if (!host) return {ok: false, error: 'peer_host_ausente'};
  if (!IS_LINUX) {
    return {
      ok: false,
      error: 'wasapi_loopback_nao_suportado',
      hint: 'No Windows o loopback WASAPI exige captura nativa; use o Linux/PipeWire por enquanto.',
    };
  }
  const preset = QUALITY[quality] || QUALITY.low;
  const binary = hasCommand('parec') ? 'parec' : hasCommand('pw-record') ? 'pw-record' : '';
  if (!binary) {
    return {
      ok: false,
      error: 'pipewire_pulse_ausente',
      hint: 'Instale `pipewire-pulse`/`pulseaudio-utils` (parec) para transmitir o áudio do sistema.',
    };
  }
  const bytesPerSample = 2 * preset.channels * (preset.sampleRate / 1000) * preset.chunkMs;
  const args =
    binary === 'parec'
      ? [
          '--format=s16le',
          `--rate=${preset.sampleRate}`,
          `--channels=${preset.channels}`,
          `--latency-msec=${preset.chunkMs}`,
          ...(monitor ? [`--device=${monitor}`] : []),
        ]
      : [
          '--format=s16',
          `--rate=${preset.sampleRate}`,
          `--channels=${preset.channels}`,
          ...(monitor ? [`--target=${monitor}`] : []),
          '-',
        ];

  const socket = dgram.createSocket('udp4');
  let child;
  try {
    child = spawn(binary, args, {stdio: ['ignore', 'pipe', 'ignore']});
  } catch (error) {
    return {ok: false, error: `audio_capture_failed: ${error.message}`};
  }

  const state = {
    process: child,
    socket,
    host,
    port: Number(port) || AUDIO_PORT,
    quality: preset.label,
    sampleRate: preset.sampleRate,
    channels: preset.channels,
    bytes: 0,
    startedAt: Date.now(),
    buffer: Buffer.alloc(0),
  };
  const frameSize = Math.max(320, Math.round(bytesPerSample));
  child.stdout.on('data', (chunk) => {
    state.buffer = Buffer.concat([state.buffer, chunk]);
    while (state.buffer.length >= frameSize) {
      const frame = state.buffer.subarray(0, frameSize);
      state.buffer = state.buffer.subarray(frameSize);
      state.bytes += frame.length;
      socket.send(frame, state.port, state.host, () => undefined);
    }
  });
  child.on('error', () => {
    capture = null;
  });
  child.on('exit', () => {
    if (capture === state) capture = null;
  });
  capture = state;
  return {ok: true, ...audioStatus(), hint: ''};
}

/** Cria o microfone virtual (null-sink + remap) de forma idempotente. */
async function ensureVirtualMic() {
  if (!IS_LINUX) {
    return {ok: false, error: 'pactl_indisponivel', hint: 'Microfone virtual é suportado no Linux/PipeWire.'};
  }
  if (!hasCommand('pactl')) {
    return {
      ok: false,
      error: 'pactl_indisponivel',
      hint: 'Instale `pipewire-pulse` (pactl) para criar o microfone virtual.',
    };
  }
  const modules = await run('pactl', ['list', 'short', 'modules']);
  if (!modules.stdout.includes(`sink_name=${VIRTUAL_SINK}`)) {
    const sink = await run('pactl', [
      'load-module',
      'module-null-sink',
      `sink_name=${VIRTUAL_SINK}`,
      'sink_properties=device.description=Pad2PS_Mic',
    ]);
    if (!sink.ok) return {ok: false, error: 'null_sink_failed', hint: sink.stderr.trim()};
  }
  const sources = await run('pactl', ['list', 'short', 'sources']);
  if (!sources.stdout.includes(VIRTUAL_SOURCE)) {
    const remap = await run('pactl', [
      'load-module',
      'module-remap-source',
      `master=${VIRTUAL_SINK}.monitor`,
      `source_name=${VIRTUAL_SOURCE}`,
      'source_properties=device.description=Pad2PS_Virtual_Mic',
    ]);
    if (!remap.ok) return {ok: false, error: 'remap_source_failed', hint: remap.stderr.trim()};
  }
  return {
    ok: true,
    sink: VIRTUAL_SINK,
    source: VIRTUAL_SOURCE,
    hint: 'Selecione “Pad2PS Virtual Mic” no Discord/OBS e mantenha o áudio do celular tocando neste app.',
  };
}

async function v4l2Status() {
  const moduleLoaded = fs.existsSync('/sys/module/v4l2loopback');
  let devices = [];
  try {
    devices = fs
      .readdirSync('/dev')
      .filter((name) => /^video\d+$/.test(name))
      .map((name) => `/dev/${name}`);
  } catch {
    devices = [];
  }
  return {
    ok: moduleLoaded,
    moduleLoaded,
    devices,
    hint: moduleLoaded
      ? 'Dispositivo de vídeo virtual detectado.'
      : 'Carregue o módulo com `sudo modprobe v4l2loopback exclusive_caps=1 card_label="Pad2PS Webcam"` e reabra o app.',
  };
}

/** Move/clica o ponteiro do PC a partir de coordenadas normalizadas do celular. */
async function pointerAction({x = 0, y = 0, kind = 'click', button = 1} = {}) {
  if (!IS_LINUX) {
    return {ok: false, error: 'pointer_requires_linux_tool'};
  }
  const tool = hasCommand('ydotool') ? 'ydotool' : hasCommand('xdotool') ? 'xdotool' : '';
  if (!tool) {
    return {
      ok: false,
      error: 'pointer_tool_ausente',
      hint: 'Instale `ydotool` (Wayland) ou `xdotool` (X11) para controlar o cursor pelo celular.',
    };
  }
  const screen = await run('xdotool', ['getdisplaygeometry']);
  const [width, height] = screen.stdout.trim().split(/\s+/).map(Number);
  const px = Math.round((Number(x) || 0) * (width || 1920));
  const py = Math.round((Number(y) || 0) * (height || 1080));
  const move =
    tool === 'ydotool'
      ? await run('ydotool', ['mousemove', '--absolute', String(px), String(py)])
      : await run('xdotool', ['mousemove', '--sync', String(px), String(py)]);
  if (!move.ok) return {ok: false, error: 'pointer_move_failed', hint: move.stderr.trim()};
  if (kind === 'move') return {ok: true, x: px, y: py};
  const click =
    tool === 'ydotool'
      ? await run('ydotool', ['click', String(button)])
      : await run('xdotool', ['click', String(button)]);
  return {ok: click.ok, x: px, y: py, error: click.ok ? '' : 'pointer_click_failed'};
}

module.exports = {
  AUDIO_PORT,
  QUALITY,
  audioStatus,
  startAudioCapture,
  stopAudioCapture,
  ensureVirtualMic,
  v4l2Status,
  pointerAction,
  hasCommand,
};
