'use strict';

/**
 * Registro dos módulos do Pad2PS Connect e mapeamento tipo de quadro -> módulo.
 *
 * O estado ativo/inativo é persistido no `lan-identity.json` (settings.modules) e é
 * autoritativo: pacotes de módulos desativados são recusados com ACK `module_disabled`
 * em vez de executados silenciosamente.
 */

/** Os 11 módulos funcionais do produto. */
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
};

/** Tipos que carregam ação executável no par remoto (roteados com ACK). */
const ACTION_TYPES = new Set(['command', 'media', 'input', 'shortcut', 'slide', 'sms']);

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
  TYPE_TO_MODULE,
  ACTION_TYPES,
  normalizeModules,
  moduleForType,
};
