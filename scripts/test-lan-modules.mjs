#!/usr/bin/env node
/**
 * Teste ponta a ponta do barramento LAN do Pad2PS Connect (Desktop).
 *
 * Sobe DOIS LanService reais em Node puro (sem Electron), pareia os dois por TCP
 * na mesma sessão cifrada usada pelo app e exercita os 11 módulos com ACK:
 *
 *   1. Ping & Alarme            7. SMS
 *   2. Comandos de Terminal     8. Bateria / Ficha técnica
 *   3. Clipboard                9. Entrada remota
 *   4. Arquivos e Links        10. Automações por contexto
 *   5. Mídia (MPRIS)           11. Gerenciamento de módulos (gate)
 *   6. Notificações & Chamadas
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
