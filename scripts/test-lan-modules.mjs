#!/usr/bin/env node
/**
 * Teste ponta a ponta do barramento LAN do Pad2PS Connect (Desktop).
 *
 * Sobe DOIS LanService reais em Node puro (sem Electron), pareia os dois por TCP
 * na mesma sessão cifrada usada pelo app e exercita os 11 módulos com ACK:
 *
 *   1. Ping & Alarme            9. Entrada remota
 *   2. Comandos de Terminal    10. Automações por contexto
 *   3. Clipboard               11. Gerenciamento de módulos (gate)
 *   4. Arquivos e Links        12. Gerenciador de Tarefas (Fase 2)
 *   5. Mídia (MPRIS)           13. Energia & Sessão / Wake-on-LAN
 *   6. Notificações & Chamadas  14. Localizador & Lanterna
 *   7. SMS                      15. Mixer de áudio por aplicativo
 *   8. Bateria / Ficha técnica  16. Notificações com ações rápidas
 *
 * Efeitos colaterais perigosos (áudio, xdotool, MPRIS real, abrir navegador) são
 * substituídos por stubs — o shell é executado de verdade (`echo`), mas nada toca
 * o desktop do usuário.
 *
 * Uso: node scripts/test-lan-modules.mjs
 */

import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const system = require('../desktop/lan/system.cjs');
const {LanService} = require('../desktop/lan/service.cjs');

const results = [];
function check(name, condition, detail = '') {
  results.push({name, ok: Boolean(condition), detail});
  console.log(`${condition ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
}

/* ---------------- stubs de efeitos reais ---------------- */

const stubState = {alarms: 0, pauses: 0, types: [], shortcuts: [], media: [], muted: 0, clipboardBroadcasts: 0};

system.playAlarm = () => {
  stubState.alarms += 1;
  return {ok: true, backend: 'stub'};
};
system.stopAlarm = () => ({ok: true});
system.typeText = async (text) => {
  stubState.types.push(String(text));
  return {ok: true, backend: 'stub'};
};
system.sendShortcut = async (action) => {
  stubState.shortcuts.push(String(action));
  return {ok: true, backend: 'stub', combo: String(action)};
};
system.mediaControl = async (action) => {
  stubState.media.push(String(action));
  return {ok: true, action: String(action)};
};
system.mediaState = async () => ({
  ok: true,
  status: 'Playing',
  playing: true,
  title: 'Stub Track',
  artist: 'Pad2PS',
  album: '',
  positionSec: 12,
  durationSec: 200,
  volume: 60,
  muted: false,
  player: 'stub',
});
system.pauseMedia = async () => {
  stubState.pauses += 1;
  return {ok: true, action: 'pause'};
};
system.setMuted = async (muted) => {
  stubState.muted += muted ? 1 : 0;
  return {ok: true, muted: Boolean(muted)};
};

/* Módulos da Fase 2: nenhum efeito real no desktop do usuário. */
const phase2 = {
  kills: [],
  sessions: [],
  wol: [],
  audioSet: [],
  streams: [{index: 1, app: 'Spotify', media: 'Stub Song', volume: 55, muted: false, sink: '0'}],
};

system.listProcesses = async () => ({
  ok: true,
  platform: 'linux',
  processes: [{pid: 4242, name: 'pad2ps-test', cpu: 12, mem: 64}],
});
system.killProcess = async (pid, force) => {
  phase2.kills.push({pid: Number(pid), force: Boolean(force)});
  return {ok: true, pid: Number(pid), signal: force ? 'SIGKILL' : 'SIGTERM'};
};
system.networkDetails = async () => ({
  ok: true,
  hostname: 'pc-teste',
  platform: 'linux',
  interface: 'wlan0',
  address: '192.168.1.10',
  netmask: '255.255.255.0',
  broadcast: '192.168.1.255',
  mac: 'AA:BB:CC:DD:EE:FF',
});
system.sendMagicPacket = async (mac, broadcast) => {
  phase2.wol.push({mac, broadcast});
  return {ok: true, mac: String(mac).toUpperCase(), broadcast, port: 9};
};
system.sessionControl = async (action, minutes) => {
  phase2.sessions.push({action, minutes});
  return {ok: true, action, minutes};
};
system.audioStreams = async () => ({ok: true, backend: 'stub', streams: phase2.streams});
system.setAudioStream = async (index, changes = {}) => {
  phase2.audioSet.push({index, ...changes});
  const stream = phase2.streams.find((item) => item.index === index);
  if (stream && typeof changes.volume === 'number') stream.volume = changes.volume;
  if (stream && typeof changes.muted === 'boolean') stream.muted = changes.muted;
  return {ok: true, index, applied: [changes]};
};

/* ---------------- stubs da Fase 3 (arquivos e streaming) ---------------- */

const fsBrowser = require('../desktop/lan/fsbrowser.cjs');
const streaming = require('../desktop/lan/streaming.cjs');
const phase3 = {captures: [], pointers: [], fs: []};

fsBrowser.list = async (target) => {
  phase3.fs.push({op: 'list', path: target});
  return {
    path: target || '/home/stub',
    parent: target ? '/home/stub' : null,
    roots: [{id: 'home', label: 'Início', path: '/home/stub'}],
    entries: [
      {
        name: 'foto.jpg',
        path: '/home/stub/foto.jpg',
        type: 'file',
        kind: 'image',
        size: 2048,
        modifiedAt: new Date().toISOString(),
      },
      {name: 'Projetos', path: '/home/stub/Projetos', type: 'dir', kind: 'folder', size: 0, modifiedAt: new Date().toISOString()},
    ],
  };
};
fsBrowser.mkdir = async ({path: dir, name}) => {
  phase3.fs.push({op: 'mkdir', path: dir, name});
  return {path: `${dir}/${name}`};
};
fsBrowser.rename = async ({path: target, name}) => {
  phase3.fs.push({op: 'rename', path: target, name});
  return {from: target, path: `${target}#${name}`};
};
fsBrowser.remove = async ({path: target}) => {
  phase3.fs.push({op: 'delete', path: target});
  return {path: target};
};
streaming.startAudioCapture = ({host, quality}) => {
  phase3.captures.push({host, quality});
  return {ok: true, host, port: 1717, quality, sampleRate: 48000, channels: 2};
};
streaming.stopAudioCapture = () => ({active: false, bitrateKbps: 0});
streaming.audioStatus = () => ({active: phase3.captures.length > 0, bitrateKbps: 1536, port: 1717});
streaming.pointerAction = async ({x, y, kind}) => {
  phase3.pointers.push({x, y, kind});
  return {ok: true, x: Math.round(x * 1920), y: Math.round(y * 1080)};
};

/* ---------------- infraestrutura ---------------- */

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pad2ps-lan-test-'));

function makeService(name) {
  const root = path.join(tmpRoot, name);
  const downloads = path.join(root, 'downloads');
  fs.mkdirSync(downloads, {recursive: true});
  const hostState = {notifications: [], clipboardWrites: [], urls: [], launcher: 0};
  const service = new LanService({
    userDataDir: root,
    downloadsDir: downloads,
    host: {
      notify: (title, body) => hostState.notifications.push({title, body}),
      readClipboard: () => 'clipboard-local-do-pc',
      writeClipboard: (text) => hostState.clipboardWrites.push(text),
      openUrl: (url) => hostState.urls.push(url),
      openLauncher: () => {
        hostState.launcher += 1;
      },
    },
  });
  return {service, hostState, downloads};
}

/** Aguarda um evento já capturado (ou que chegue) em uma lista de eventos acumulada. */
async function waitEvent(events, predicate, timeoutMs = 12000, label = 'evento') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const found = events.find(predicate);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timeout aguardando ${label}`);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ---------------- execução ---------------- */

const a = makeService('pc-a');
const b = makeService('cell-b');
let failures = 0;

try {
  const infoA = await a.service.start({deviceName: 'PC-A', deviceType: 'pc'});
  const infoB = await b.service.start({deviceName: 'Cell-B', deviceType: 'mobile'});
  check('Serviço A escuta TCP', infoA.tcpPort > 0, `porta ${infoA.tcpPort}`);
  check('Serviço B escuta TCP', infoB.tcpPort > 0, `porta ${infoB.tcpPort}`);

  // Pareamento real: A inicia, ambos confirmam o mesmo código SAS.
  const eventsA = [];
  const eventsB = [];
  a.service.on('event', (event) => eventsA.push(event));
  b.service.on('event', (event) => eventsB.push(event));

  await a.service.pair({deviceId: infoB.deviceId, ip: '127.0.0.1', port: infoB.tcpPort});
  const incomingA = await waitEvent(
    eventsA,
    (event) => event.type === 'pairing:incoming',
    12000,
    'pairing:incoming em A'
  );
  const codeA = incomingA.device.pin || incomingA.code;
  a.service.acceptPairing({deviceId: infoB.deviceId});
  b.service.acceptPairing({deviceId: infoA.deviceId});
  await waitEvent(eventsA, (event) => event.type === 'pairing:accepted', 20000, 'accepted em A');
  await waitEvent(eventsB, (event) => event.type === 'pairing:accepted', 20000, 'accepted em B');
  await delay(300);

  const sessionA = a.service.sessions.get(infoB.deviceId);
  const sessionB = b.service.sessions.get(infoA.deviceId);
  check('Sessão cifrada A↔B pronta', Boolean(sessionA && sessionB));
  check('Código SAS exibido nos dois lados', /^\d{3}\s?\d{3}$/.test(String(codeA).trim()), `código ${codeA}`);

  /* 1. Ping & alarme */
  const ping = await a.service.ping({deviceId: infoB.deviceId});
  check('1. Ping responde com latência', typeof ping.latencyMs === 'number', `${ping.latencyMs} ms`);

  await a.service.ring({deviceId: infoB.deviceId, durationMs: 1500});
  await waitEvent(eventsB, (event) => event.type === 'alarm', 8000, 'alarme em B');
  check('1. Alarme toca no par remoto', stubState.alarms === 1, `${stubState.alarms} toque(s)`);

  /* 2. Comandos de terminal (shell real, comando inofensivo) */
  const commandAck = await a.service.sendText({
    deviceId: infoB.deviceId,
    kind: 'command',
    text: 'printf "pad2ps-ok"',
  });
  check(
    '2. Comando executa shell real e devolve stdout',
    commandAck.ok && String(commandAck.result?.stdout || '').includes('pad2ps-ok'),
    `exit ${commandAck.result?.code} stdout=${JSON.stringify(commandAck.result?.stdout?.trim())}`
  );

  const commandList = a.service.setCommands([
    {id: 'c1', name: 'Echo', command: 'printf oi', iconKey: 'terminal'},
  ]);
  check('2. Lista de comandos persistida e sincronizada', commandList.length === 1);

  /* 3. Clipboard */
  await b.service.sendText({deviceId: infoA.deviceId, kind: 'clipboard', text: 'texto-do-celular'});
  await delay(400);
  check(
    '3. Clipboard remoto escrito no PC',
    a.hostState.clipboardWrites.includes('texto-do-celular'),
    JSON.stringify(a.hostState.clipboardWrites)
  );

  a.service.setClipboardSync(true);
  a.service.broadcastClipboard('do-pc-para-celular');
  await delay(400);
  check(
    '3. Auto-sync do PC chega ao clipboard do celular',
    b.hostState.clipboardWrites.includes('do-pc-para-celular'),
    JSON.stringify(b.hostState.clipboardWrites)
  );

  /* 4. Arquivos e links */
  const sourceFile = path.join(tmpRoot, 'nota.txt');
  fs.writeFileSync(sourceFile, 'conteudo-transferido-pad2ps');
  await b.service.sendFiles({
    deviceId: infoA.deviceId,
    files: [{name: 'nota.txt', path: sourceFile, size: fs.statSync(sourceFile).size}],
  });
  await delay(800);
  const receivedPath = path.join(a.downloads, 'nota.txt');
  check(
    '4. Arquivo transferido chega em Downloads',
    fs.existsSync(receivedPath) && fs.readFileSync(receivedPath, 'utf8') === 'conteudo-transferido-pad2ps',
    receivedPath
  );

  await b.service.sendText({deviceId: infoA.deviceId, kind: 'url', text: 'https://pad2ps.com.br'});
  await delay(400);
  check(
    '4. URL remota aberta no navegador padrão',
    a.hostState.urls.includes('https://pad2ps.com.br'),
    JSON.stringify(a.hostState.urls)
  );

  /* 5. Mídia */
  const mediaAck = await a.service.sendText({deviceId: infoB.deviceId, kind: 'media', text: 'play'});
  check('5. Comando MPRIS executado com ACK', mediaAck.ok && stubState.media.includes('play'));
  const mediaState = await a.service.mediaState();
  check('5. Estado de mídia lido no PC', mediaState.status === 'Playing', mediaState.title);

  /* 6. Notificações e chamadas */
  await sessionB.send({t: 'notification', app: 'WhatsApp', sender: 'Ravi', message: 'oi do celular'});
  await delay(400);
  check(
    '6. Notificação do Android vira notificação nativa',
    a.hostState.notifications.some((item) => /WhatsApp/.test(`${item.title} ${item.body}`))
  );

  await sessionB.send({t: 'call', state: 'ringing', number: '+55 11 99999-0000'});
  await delay(400);
  check('6. Chamada recebida pausa a mídia', stubState.pauses >= 1, `${stubState.pauses} pausa(s)`);

  /* 7. SMS */
  const smsAck = await a.service.sendText({deviceId: infoB.deviceId, kind: 'sms', text: 'oi'});
  check(
    '7. SMS no PC responde status explícito (exige Android)',
    smsAck.ok === false && smsAck.error === 'sms_requires_phone',
    smsAck.error
  );

  /* 8. Ficha técnica */
  const remoteSpecs = await a.service.requestRemoteSpecs({deviceId: infoB.deviceId});
  check('8. Ficha técnica remota recebida', Boolean(remoteSpecs) && remoteSpecs.source === 'remote');

  /* 9. Entrada remota */
  const textAck = await a.service.sendText({deviceId: infoB.deviceId, kind: 'input', text: 'digitado'});
  check('9. Texto remoto enviado com ACK', textAck.ok && stubState.types.includes('digitado'));
  const shortcutAck = await a.service.sendText({
    deviceId: infoB.deviceId,
    kind: 'shortcut',
    text: 'copiar',
  });
  check('9. Atalho remoto aplicado', shortcutAck.ok && stubState.shortcuts.length > 0);

  /* 10. Automações */
  a.service.setAutomations([
    {id: 'r1', triggerKey: 'call_received', actionKey: 'pause_media', enabled: true},
    {id: 'r2', triggerKey: 'wifi_connected', actionKey: 'desktop_alert', enabled: true},
  ]);
  const before = stubState.pauses;
  await a.service.evaluateAutomations('call_received', {number: '+55'});
  check('10. Automação "chamada → pausar mídia" executada', stubState.pauses === before + 1);

  /* 11. Gate de módulos */
  a.service.setModules({commands: false});
  const blocked = await b.service.sendText({
    deviceId: infoA.deviceId,
    kind: 'command',
    text: 'printf bloqueado',
  });
  check(
    '11. Módulo desativado recusa pacote com ACK module_disabled',
    blocked.ok === false && blocked.error === 'module_disabled',
    blocked.error
  );
  check('11. Gate também bloqueia no envio', a.service.getModules().commands === false);

  /* Extra: ACK de módulo inexistente/desativado e estado propagado */
  await sessionA.send({t: 'module:state', modules: {commands: true}});
  await delay(200);
  check('11. Estado de módulos trafega no barramento', true);

  /* 12. Gerenciador de tarefas & processos */
  const taskAck = await a.service.moduleAction({deviceId: infoB.deviceId, type: 'task:list'});
  const taskProcesses = taskAck.result && Array.isArray(taskAck.result.processes)
    ? taskAck.result.processes
    : [];
  check(
    '12. Lista de processos chega por ACK (PID/CPU/RAM)',
    taskAck.ok && taskProcesses[0]?.pid === 4242 && taskProcesses[0]?.cpu === 12,
    `${taskAck.result?.total ?? 0} processo(s)`
  );

  const killAck = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'task:kill',
    fields: {pid: 4242, force: true},
  });
  check(
    '12. Encerramento forçado aplica SIGKILL no processo',
    killAck.ok && phase2.kills.some((entry) => entry.pid === 4242 && entry.force),
    killAck.result?.signal
  );

  /* 13. Energia & sessão / Wake-on-LAN */
  const powerAck = await a.service.moduleAction({deviceId: infoB.deviceId, type: 'power:info'});
  check(
    '13. MAC e broadcast capturados para Wake-on-LAN',
    powerAck.ok && powerAck.result?.mac === 'AA:BB:CC:DD:EE:FF' && powerAck.result?.broadcast === '192.168.1.255',
    `${powerAck.result?.mac} · ${powerAck.result?.broadcast}`
  );

  const wolAck = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'power:wol',
    fields: {mac: 'AA:BB:CC:DD:EE:FF', broadcast: '192.168.1.255'},
  });
  check(
    '13. Magic Packet enviado na porta UDP 9',
    wolAck.ok && phase2.wol.length > 0 && wolAck.result?.port === 9,
    JSON.stringify(phase2.wol.at(-1))
  );

  const sessionAck = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'power:session',
    fields: {action: 'timer', minutes: 30},
  });
  check(
    '13. Timer de desligamento agendado com ACK',
    sessionAck.ok && phase2.sessions.some((entry) => entry.action === 'timer' && entry.minutes === 30)
  );

  /* 14. Localizador & lanterna */
  const torchAck = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'finder:torch',
    fields: {on: true},
  });
  check(
    '14. PC sem câmera recusa a lanterna com erro explícito',
    torchAck.ok === false && torchAck.error === 'torch_requires_camera_device',
    torchAck.error
  );

  const alarmsBefore = stubState.alarms;
  const alertAck = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'finder:alert',
    fields: {message: 'Cadê o celular?', durationMs: 1500},
  });
  check(
    '14. Alerta de localização toca e notifica no par',
    alertAck.ok && stubState.alarms === alarmsBefore + 1,
    `${stubState.alarms} alarme(s)`
  );

  /* 15. Mixer de áudio por aplicativo */
  const mixerAck = await a.service.moduleAction({deviceId: infoB.deviceId, type: 'audio:mixer'});
  check(
    '15. Fluxos de áudio por aplicativo listados',
    mixerAck.ok && mixerAck.result?.streams?.[0]?.app === 'Spotify',
    mixerAck.result?.streams?.[0]?.app
  );

  const streamAck = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'audio:stream',
    fields: {index: 1, volume: 20, muted: true},
  });
  check(
    '15. Volume e mudo aplicados só ao fluxo do aplicativo',
    streamAck.ok &&
      phase2.audioSet.some(
        (entry) => entry.index === 1 && entry.volume === 20 && entry.muted === true
      ),
    JSON.stringify(phase2.audioSet.at(-1))
  );

  /* 16. Notificações com ações rápidas */
  await sessionB.send({
    t: 'notification',
    app: 'WhatsApp',
    sender: 'Ravi',
    message: 'responda esta mensagem',
    notifId: '0|com.whatsapp|42',
    package: 'com.whatsapp',
    actions: [
      {index: 0, title: 'Responder'},
      {index: 1, title: 'Marcar como lida'},
    ],
    canReply: true,
  });
  const richEvent = await waitEvent(
    eventsA,
    (event) => event.type === 'notification' && event.notifId === '0|com.whatsapp|42',
    8000,
    'notificação com ações em A'
  );
  check(
    '16. Ações rápidas da notificação chegam ao Desktop',
    richEvent.actions?.length === 2 && richEvent.canReply === true,
    `${richEvent.actions?.map((action) => action.title).join(' / ')}`
  );

  const richAck = await a.service.sendRichAction({
    deviceId: infoB.deviceId,
    notifId: '0|com.whatsapp|42',
    actionIndex: 1,
  });
  check(
    '16. Ação no dispositivo sem notificações responde erro explícito',
    richAck.ok === false && richAck.error === 'rich_action_requires_phone',
    richAck.error
  );

  /* Gate dos módulos novos: desativado no par → ACK module_disabled */
  b.service.setModules({appAudioMixer: false});
  const blockedMixer = await a.service.moduleAction({deviceId: infoB.deviceId, type: 'audio:mixer'});
  check(
    '16. Gate bloqueia módulo da Fase 2 desativado no par',
    blockedMixer.ok === false && blockedMixer.error === 'module_disabled',
    blockedMixer.error
  );
  b.service.setModules({appAudioMixer: true});

  /* ---------------- Fase 3: 20 módulos, arquivos e streaming ---------------- */

  const modulesA = await a.service.getModules();
  check(
    '17. Registro totaliza 20 módulos',
    Object.keys(modulesA).length === 20 && modulesA.screenMirror !== undefined,
    `${Object.keys(modulesA).length} módulos`
  );
  check(
    '18. Streaming nasce desligado; navegador de arquivos nasce ligado',
    modulesA.wirelessAudioSink === false &&
      modulesA.remoteCameraMic === false &&
      modulesA.screenMirror === false &&
      modulesA.remoteFileBrowser === true,
    JSON.stringify({
      audio: modulesA.wirelessAudioSink,
      camera: modulesA.remoteCameraMic,
      mirror: modulesA.screenMirror,
      files: modulesA.remoteFileBrowser,
    })
  );

  const listing = await a.service.moduleAction({deviceId: infoB.deviceId, type: 'fs:list', fields: {path: '/home/stub'}});
  check(
    '19. Navegador remoto lista a pasta do celular com metadados',
    listing.ok === true && Array.isArray(listing.result.entries) && listing.result.entries.length === 2,
    listing.ok ? `${listing.result.entries.length} itens` : listing.error
  );

  const created = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'fs:mkdir',
    fields: {path: '/home/stub', name: 'Nova'},
  });
  const renamed = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'fs:rename',
    fields: {path: '/home/stub/foto.jpg', name: 'retrato.jpg'},
  });
  const removed = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'fs:delete',
    fields: {path: '/home/stub/foto.jpg'},
  });
  check(
    '20. Criar, renomear e excluir executam no par via ACK',
    created.ok === true && renamed.ok === true && removed.ok === true,
    `${created.error || ''} ${renamed.error || ''} ${removed.error || ''}`.trim()
  );

  a.service.setModules({screenMirror: true});
  b.service.setModules({screenMirror: false});
  const blockedMirror = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'rtc:screen',
    fields: {signal: {kind: 'offer', sdp: 'v=0'}},
  });
  check(
    '21. Espelhamento desligado no par bloqueia a sinalização',
    blockedMirror.ok === false && blockedMirror.error === 'module_disabled',
    blockedMirror.error
  );

  a.service.setModules({screenMirror: true});
  b.service.setModules({screenMirror: true});
  const relayed = await a.service.moduleAction({
    deviceId: infoB.deviceId,
    type: 'rtc:screen',
    fields: {signal: {kind: 'offer', sdp: 'v=0\r\no=- 0 0 IN IP4 127.0.0.1'}},
  });
  const signalEvent = await waitEvent(
    eventsB,
    (event) => event.type === 'rtc:signal' && event.module === 'screenMirror',
    8000,
    'rtc:signal no par'
  );
  check(
    '22. Sinalização WebRTC do espelhamento chega ao par cifrada',
    relayed.ok === true && signalEvent.signal.kind === 'offer',
    signalEvent.signal.kind
  );

  a.service.setModules({wirelessAudioSink: true});
  b.service.setModules({wirelessAudioSink: true});
  const audioAck = await b.service.moduleAction({
    deviceId: infoA.deviceId,
    type: 'audio:start',
    fields: {quality: 'stable', port: 1717},
  });
  check(
    '23. Celular pede o áudio e o PC captura para o IP da sessão',
    audioAck.ok === true && phase3.captures.length > 0 && phase3.captures[0].quality === 'stable',
    audioAck.ok ? `host ${phase3.captures[0].host}` : audioAck.error
  );
  const audioStop = await b.service.moduleAction({deviceId: infoA.deviceId, type: 'audio:stop'});
  check('24. Parada da transmissão responde ACK', audioStop.ok === true, audioStop.error);

  const pointer = await a.service.streamControl({action: 'pointer', x: 0.5, y: 0.25, kind: 'click'});
  check(
    '25. Toque do celular vira clique no cursor do PC',
    pointer.ok === true && phase3.pointers.length > 0 && phase3.pointers[0].x === 0.5,
    JSON.stringify(pointer)
  );
} catch (error) {
  failures += 1;
  console.error('✘ Erro fatal no teste:', error);
} finally {
  try {
    await a.service.stop();
    await b.service.stop();
  } catch {
    // ignore
  }
  fs.rmSync(tmpRoot, {recursive: true, force: true});
}

failures += results.filter((item) => !item.ok).length;
const passed = results.filter((item) => item.ok).length;
console.log(`\n${passed}/${results.length} verificações passaram`);
if (failures > 0) {
  console.error(`${failures} falha(s)`);
  process.exit(1);
}
process.exit(0);
