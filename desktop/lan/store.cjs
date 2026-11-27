'use strict';

/**
 * Persistência local da identidade e dos dispositivos pareados.
 * Arquivo: <userData>/lan-identity.json — nunca sai da máquina.
 */

const fs = require('fs');
const path = require('path');
const {randomHex, fingerprintFromSecret} = require('./crypto.cjs');
const {normalizeModules} = require('./modules.cjs');

const FILE_NAME = 'lan-identity.json';

class LanStore {
  constructor(directory) {
    this.directory = directory;
    this.filePath = path.join(directory, FILE_NAME);
    this.state = this.load();
  }

  load() {
    try {
      fs.mkdirSync(this.directory, {recursive: true});
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return this.sanitize(parsed);
    } catch {
      const fresh = this.sanitize({});
      this.state = fresh;
      this.persist();
      return fresh;
    }
  }

  sanitize(value) {
    const state = value && typeof value === 'object' ? value : {};
    const identity = state.identity && typeof state.identity === 'object' ? state.identity : {};
    return {
      identity: {
        id: typeof identity.id === 'string' && identity.id ? identity.id : `pc-${randomHex(8)}`,
        secret: typeof identity.secret === 'string' && identity.secret ? identity.secret : randomHex(32),
        name: typeof identity.name === 'string' ? identity.name : '',
      },
      sessions: typeof state.sessions === 'number' ? state.sessions : 0,
      paired: Array.isArray(state.paired)
        ? state.paired
            .filter((peer) => peer && typeof peer.id === 'string' && typeof peer.pairKey === 'string')
            .map((peer) => ({
              id: peer.id,
              name: typeof peer.name === 'string' ? peer.name : 'Dispositivo',
              fingerprint: typeof peer.fingerprint === 'string' ? peer.fingerprint : '',
              pairKey: peer.pairKey,
              lastIp: typeof peer.lastIp === 'string' ? peer.lastIp : '',
              pairedAt: typeof peer.pairedAt === 'string' ? peer.pairedAt : new Date().toISOString(),
            }))
        : [],
      settings: {
        // Execução de shell remoto é o recurso do módulo Comandos: liberado por padrão
        // (sessões são autenticadas por ECDH+SAS) e pode ser desligado explicitamente.
        allowRemoteCommands:
          state.settings && typeof state.settings.allowRemoteCommands === 'boolean'
            ? state.settings.allowRemoteCommands
            : true,
        autoAcceptFiles:
          state.settings && state.settings.autoAcceptFiles === 'never' ? 'never' : 'paired',
        modules: normalizeModules(state.settings && state.settings.modules),
        automations: Array.isArray(state.automations) ? state.automations : [],
      },
      automations: Array.isArray(state.automations) ? state.automations : [],
      commands: Array.isArray(state.commands) ? state.commands : [],
    };
  }

  persist() {
    try {
      fs.mkdirSync(this.directory, {recursive: true});
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Falha de disco não deve derrubar o serviço.
    }
  }

  get identity() {
    return this.state.identity;
  }

  get fingerprint() {
    return fingerprintFromSecret(this.state.identity.secret);
  }

  setDeviceName(name) {
    this.state.identity.name = String(name || '').slice(0, 64);
    this.persist();
  }

  get settings() {
    return this.state.settings;
  }

  setSettings(partial) {
    this.state.settings = {...this.state.settings, ...partial};
    this.persist();
  }

  /** Estado ativo/inativo dos módulos (persistido, autoritativo no backend). */
  get modules() {
    const normalized = normalizeModules(this.state.settings.modules);
    this.state.settings.modules = normalized;
    return normalized;
  }

  setModules(partial) {
    this.state.settings.modules = normalizeModules({...this.modules, ...(partial || {})});
    this.persist();
    return this.state.settings.modules;
  }

  get automations() {
    return Array.isArray(this.state.automations) ? [...this.state.automations] : [];
  }

  setAutomations(rules) {
    this.state.automations = Array.isArray(rules) ? rules : [];
    this.persist();
    return this.automations;
  }

  get commands() {
    return Array.isArray(this.state.commands) ? [...this.state.commands] : [];
  }

  setCommands(commands) {
    this.state.commands = Array.isArray(commands) ? commands : [];
    this.persist();
    return this.commands;
  }

  listPaired() {
    return [...this.state.paired];
  }

  getPaired(id) {
    return this.state.paired.find((peer) => peer.id === id) || null;
  }

  upsertPaired(peer) {
    const index = this.state.paired.findIndex((entry) => entry.id === peer.id);
    const record = {
      id: peer.id,
      name: peer.name || 'Dispositivo',
      fingerprint: peer.fingerprint || '',
      pairKey: peer.pairKey,
      lastIp: peer.lastIp || '',
      pairedAt: peer.pairedAt || new Date().toISOString(),
    };
    if (index >= 0) {
      this.state.paired[index] = {...this.state.paired[index], ...record};
    } else {
      this.state.paired.push(record);
    }
    this.persist();
    return record;
  }

  removePaired(id) {
    this.state.paired = this.state.paired.filter((peer) => peer.id !== id);
    this.persist();
  }
}

module.exports = {LanStore};
