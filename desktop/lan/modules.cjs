'use strict';

/**
 * Registro dos módulos do Pad2PS Connect e mapeamento tipo de quadro -> módulo.
 *
 * O estado ativo/inativo é persistido no `lan-identity.json` (settings.modules) e é
 * autoritativo: pacotes de módulos desativados são recusados com ACK `module_disabled`
 * em vez de executados silenciosamente.
 */

/** Os 20 módulos funcionais do produto (11 base + 5 da Fase 2 + 4 da Fase 3). */
const MODULE_IDS = [
  'findDevice',
  'commands',
  'clipboard',
  'files',
  'media',
  'notifications',
  'sms',
  'specs',
  'input',
  'automations',
  'moduleManager',
  'taskManager',
  'powerSession',
  'deviceFinder',
  'appAudioMixer',
  'richNotifications',
  'remoteFileBrowser',
  'wirelessAudioSink',
  'remoteCameraMic',
  'screenMirror',
];

const DEFAULT_MODULES = {
  findDevice: true,
  commands: true,
  clipboard: true,
  files: true,
  media: true,
  notifications: true,
  sms: true,
  specs: true,
  input: true,
  automations: true,
  moduleManager: true,
  taskManager: true,
  powerSession: true,
  deviceFinder: true,
  appAudioMixer: true,
  richNotifications: true,
  // Streaming consome bateria e CPU: nasce desligado até o usuário ativar.
  remoteFileBrowser: true,
  wirelessAudioSink: false,
  remoteCameraMic: false,
  screenMirror: false,
};

/** Tipo de quadro do protocolo -> módulo responsável. */
const TYPE_TO_MODULE = {
  ping: 'findDevice',
  pong: 'findDevice',
  alarm: 'findDevice',
  'alarm:stop': 'findDevice',

  command: 'commands',

  clipboard: 'clipboard',

  'file:offer': 'files',
  'file:accept': 'files',
  'file:reject': 'files',
  'file:chunk': 'files',
  'file:end': 'files',
  'file:cancel': 'files',
  filedownload: 'files',
  url: 'files',

  media: 'media',
  'media:state': 'media',

  notification: 'notifications',
  call: 'notifications',

  sms: 'sms',

  specs: 'specs',
  'specs:request': 'specs',

  input: 'input',
  shortcut: 'input',
  slide: 'input',

  'module:state': 'moduleManager',
  'module:get': 'moduleManager',

  'task:list': 'taskManager',
  'task:kill': 'taskManager',

  'power:info': 'powerSession',
  'power:wol': 'powerSession',
  'power:session': 'powerSession',

  'finder:torch': 'deviceFinder',
  'finder:alert': 'deviceFinder',

  'audio:mixer': 'appAudioMixer',
  'audio:stream': 'appAudioMixer',

  'rich:action': 'richNotifications',

  'fs:list': 'remoteFileBrowser',
  'fs:mkdir': 'remoteFileBrowser',
  'fs:rename': 'remoteFileBrowser',
  'fs:delete': 'remoteFileBrowser',
  'fs:download': 'remoteFileBrowser',
  'fs:upload': 'remoteFileBrowser',

  'audio:start': 'wirelessAudioSink',
  'audio:stop': 'wirelessAudioSink',
  'audio:stats': 'wirelessAudioSink',
  'rtc:audio': 'wirelessAudioSink',

  'rtc:camera': 'remoteCameraMic',

  'rtc:screen': 'screenMirror',
  'pointer:click': 'screenMirror',
};

/** Tipos que carregam ação executável no par remoto (roteados com ACK). */
const ACTION_TYPES = new Set([
  'command',
  'media',
  'input',
  'shortcut',
  'slide',
  'sms',
  'task:list',
  'task:kill',
  'power:info',
  'power:wol',
  'power:session',
  'finder:torch',
  'finder:alert',
  'audio:mixer',
  'audio:stream',
  'rich:action',
  'fs:list',
  'fs:mkdir',
  'fs:rename',
  'fs:delete',
  'fs:download',
  'fs:upload',
  'audio:start',
  'audio:stop',
  'audio:stats',
  'rtc:audio',
  'rtc:camera',
  'rtc:screen',
  'pointer:click',
]);

/** Rótulos exibidos na UI e nos logs de diagnóstico. */
const MODULE_LABELS = {
  findDevice: 'Ping & Alarme',
  commands: 'Comandos de Terminal',
  clipboard: 'Área de Transferência',
  files: 'Arquivos e Links',
  media: 'Controle Multimídia',
  notifications: 'Notificações & Chamadas',
  sms: 'Central de SMS',
  specs: 'Bateria & Ficha Técnica',
  input: 'Entrada Remota',
  automations: 'Automações por Contexto',
  moduleManager: 'Gerenciamento de Módulos',
  taskManager: 'Gerenciador de Tarefas & Processos',
  powerSession: 'Energia & Sessão (Wake-on-LAN)',
  deviceFinder: 'Localizador & Lanterna',
  appAudioMixer: 'Mixer de Áudio por Aplicativo',
  richNotifications: 'Notificações com Ações Rápidas',
  remoteFileBrowser: 'Navegador de Arquivos Remoto',
  wirelessAudioSink: 'Áudio sem Fio (PC → Celular)',
  remoteCameraMic: 'Câmera e Microfone do Celular',
  screenMirror: 'Segunda Tela / Espelhamento',
};

/** Categoria de cada módulo na grade da interface. */
const MODULE_CATEGORIES = {
  findDevice: 'controle',
  commands: 'sistema',
  clipboard: 'transferencia',
  files: 'transferencia',
  media: 'controle',
  notifications: 'sistema',
  sms: 'sistema',
  specs: 'sistema',
  input: 'controle',
  automations: 'automacoes',
  moduleManager: 'sistema',
  taskManager: 'sistema',
  powerSession: 'sistema',
  deviceFinder: 'controle',
  appAudioMixer: 'controle',
  richNotifications: 'sistema',
  remoteFileBrowser: 'transferencia',
  wirelessAudioSink: 'controle',
  remoteCameraMic: 'controle',
  screenMirror: 'controle',
};

function normalizeModules(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const result = {};
  MODULE_IDS.forEach((id) => {
    result[id] = typeof source[id] === 'boolean' ? source[id] : DEFAULT_MODULES[id];
  });
  return result;
}

function moduleForType(type) {
  return TYPE_TO_MODULE[String(type || '')] || null;
}

module.exports = {
  MODULE_IDS,
  DEFAULT_MODULES,
  MODULE_LABELS,
  MODULE_CATEGORIES,
  TYPE_TO_MODULE,
  ACTION_TYPES,
  normalizeModules,
  moduleForType,
};
