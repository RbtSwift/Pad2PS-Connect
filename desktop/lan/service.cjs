'use strict';

/**
 * Orquestrador da camada de rede local do Pad2PS Connect (Desktop).
 * Une descoberta UDP, servidor TCP, sessões seguras, arquivos, clipboard,
 * alarme, ping e especificações reais do dispositivo.
 */

const net = require('net');
const os = require('os');
const fs = require('fs');
const path = require('path');
const {EventEmitter} = require('events');
const {execFile} = require('child_process');

const {NET} = require('./protocol.cjs');
const {LanStore} = require('./store.cjs');
const {LanDiscovery} = require('./discovery.cjs');
const {LanSession} = require('./session.cjs');
const specsLib = require('./specs.cjs');
const system = require('./system.cjs');
const fsBrowser = require('./fsbrowser.cjs');
const streaming = require('./streaming.cjs');
const {ACTION_TYPES, moduleForType} = require('./modules.cjs');

const VIRTUAL_IFACE = /^(docker|veth|virbr|br-|vmnet|vboxnet|tun|tap|zt|tailscale|wg|lo)/i;
const WIFI_IFACE = /^(wl|wlan|wlp|wlo|ath|ra|wifi)/i;

function ipv4Candidates() {
  const result = [];
  const interfaces = os.networkInterfaces();
  Object.entries(interfaces).forEach(([name, entries]) => {
    (entries || []).forEach((entry) => {
      if (entry && entry.family === 'IPv4' && !entry.internal) {
        result.push({name, address: entry.address});
      }
    });
  });
  return result;
}

/** IP real da LAN/Wi-Fi (ignora 127.0.0.1, bridges virtuais e link-local). */
function preferredLocalAddress() {
  const candidates = ipv4Candidates().filter((item) => !item.address.startsWith('169.254.'));
  const wifi = candidates.find((item) => WIFI_IFACE.test(item.name) && !VIRTUAL_IFACE.test(item.name));
  const physical = candidates.find((item) => !VIRTUAL_IFACE.test(item.name));
  const chosen = wifi || physical || candidates[0];
  return chosen ? chosen.address : '';
}

function localAddresses() {
  const preferred = preferredLocalAddress();
  const all = ipv4Candidates().map((item) => item.address);
  const ordered = preferred ? [preferred, ...all.filter((address) => address !== preferred)] : all;
  return [...new Set(ordered)];
}

function execArgs(command, args, timeout = 4000) {
  return new Promise((resolve) => {
    try {
      execFile(command, args, {timeout}, (error, stdout, stderr) => {
        resolve({ok: !error, stdout: String(stdout || ''), stderr: String(stderr || '')});
      });
    } catch (error) {
      resolve({ok: false, stdout: '', stderr: error.message});
    }
  });
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '0.0.0.0');
  });
}

class LanService extends EventEmitter {
  /**
   * @param {{userDataDir:string, downloadsDir:string, host?:object}} options
   * `host` injeta os efeitos que dependem do Electron (notificação, clipboard,
   * abrir URL). Sem ele, os testes rodam sem tocar na sessão gráfica.
   */
  constructor({userDataDir, downloadsDir, host}) {
    super();
    const hooks = host && typeof host === 'object' ? host : {};
    this.host = {
      notify: typeof hooks.notify === 'function' ? hooks.notify : () => {},
      readClipboard: typeof hooks.readClipboard === 'function' ? hooks.readClipboard : () => '',
      writeClipboard: typeof hooks.writeClipboard === 'function' ? hooks.writeClipboard : () => {},
      openUrl: typeof hooks.openUrl === 'function' ? hooks.openUrl : () => {},
      openLauncher: typeof hooks.openLauncher === 'function' ? hooks.openLauncher : () => {},
    };
    this.store = new LanStore(userDataDir);
    this.downloadsDir = downloadsDir;
    this.server = null;
    this.port = 0;
    this.started = false;
    /** Token secreto do QR Code da sessão (autoriza o pareamento automático). */
    this.pairToken = '';
    this.deviceName = this.store.identity.name || os.hostname();
    this.deviceType = 'pc';
    this.battery = {percentage: null, charging: false};
    this.display = null;
    this.roster = new Map();
    this.sessions = new Map();
    this.pendingPairing = new Map();
    this.clipboardSyncEnabled = true;
    this.specsCache = null;
    this.specsCacheAt = 0;
    this.batteryTimer = null;
  }

  /* ---------------- lifecycle ---------------- */

  async start({deviceName, deviceType} = {}) {
    if (typeof deviceName === 'string' && deviceName.trim()) {
      this.deviceName = deviceName.trim().slice(0, 64);
      this.store.setDeviceName(this.deviceName);
    }
    this.deviceType = deviceType === 'mobile' ? 'mobile' : 'pc';

    if (this.started) {
      this.discovery?.announce();
      return this.info();
    }

    // Nenhum PIN é criado aqui: o código de 6 dígitos só nasce após o handshake
    // TCP (pair_request_ack) de uma sessão real.
    this.pairToken = require('crypto').randomBytes(16).toString('hex');
    this.battery = await specsLib.readBattery();

    this.server = net.createServer((socket) => this.onInboundSocket(socket));
    try {
      await listen(this.server, NET.DEFAULT_TCP_PORT);
    } catch {
      await listen(this.server, 0);
    }
    this.port = this.server.address().port;

    this.discovery = new LanDiscovery({
      identity: () => this.currentIdentity(),
      tcpPort: () => this.port,
      log: (message) => this.log(message),
    });
    this.discovery.on('device', (device) => this.onDiscovered(device));
    this.discovery.on('device:lost', (id) => this.onLost(id));
    this.discovery.start();

    this.batteryTimer = setInterval(async () => {
      this.battery = await specsLib.readBattery();
      if (typeof this.battery.percentage === 'number' && this.battery.percentage < 15) {
        void this.evaluateAutomations('battery_below_15', {battery: this.battery});
      }
    }, 60_000);
    if (this.batteryTimer.unref) this.batteryTimer.unref();

    this.started = true;
    this.log(`Pad2PS Connect pronto: "${this.deviceName}" escutando TCP ${this.port}`);
    return this.info();
  }

  async stop() {
    clearInterval(this.batteryTimer);
    this.batteryTimer = null;
    this.discovery?.stop();
    this.discovery = null;
    this.sessions.forEach((session) => session.destroy(new Error('Serviço encerrado')));
    this.sessions.clear();
    this.pendingPairing.clear();
    if (this.server) {
      const server = this.server;
      await new Promise((resolve) => {
        server.close(() => resolve());
        // Encerra conexões pendentes para o close não ficar preso no handshake.
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
      });
      this.server = null;
    }
    this.started = false;
    this.port = 0;
  }

  info() {
    return {
      deviceId: this.store.identity.id,
      deviceName: this.deviceName,
      tcpPort: this.port,
      addresses: localAddresses(),
      sessionPin: '',
    };
  }

  currentIdentity() {
    return {
      id: this.store.identity.id,
      name: this.deviceName,
      deviceType: this.deviceType,
      kind: specsLib.kindForPlatform(),
      os: specsLib.platformLabel(),
      port: this.port,
      fingerprint: this.store.fingerprint,
      battery: this.battery.percentage,
      charging: this.battery.charging,
    };
  }

  setDisplay(display) {
    this.display = display;
    this.specsCacheAt = 0;
  }

  /* ---------------- helpers ---------------- */

  log(message) {
    this.emit('event', {type: 'log', message: String(message)});
  }

  emitEvent(event) {
    this.emit('event', event);
  }

  decorate(device) {
    if (!device) return null;
    return {
      ...device,
      paired: Boolean(this.store.getPaired(device.id)) || Boolean(device.paired),
      online: device.online !== false,
    };
  }

  listDevices() {
    return [...this.roster.values()].map((device) => this.decorate(device));
  }

  getState() {
    return {
      deviceId: this.store.identity.id,
      sessionPin: '',
      devices: this.listDevices(),
    };
  }

  onDiscovered(device) {
    const decorated = this.decorate(device);
    this.roster.set(decorated.id, decorated);
    this.discovery?.markPaired(decorated.id, decorated.paired);
    this.emitEvent({type: 'device', device: decorated});
  }

  onLost(id) {
    const device = this.roster.get(id);
    this.roster.delete(id);
    if (device) this.emitEvent({type: 'device:lost', id});
  }

  /* ---------------- inbound ---------------- */

  onInboundSocket(socket) {
    const session = new LanSession(socket, {
      role: 'responder',
      identity: this.currentIdentity(),
      store: this.store,
      downloadsDir: this.downloadsDir,
      pairToken: this.pairToken,
      isModuleEnabled: (moduleId) => this.isModuleEnabled(moduleId),
      log: (message) => this.log(message),
    });
    this.wireSession(session);
  }

  wireSession(session) {
    session.on('ready', ({device}) => {
      const decorated = this.decorate(device);
      this.sessions.set(decorated.id, session);
      this.roster.set(decorated.id, {...(this.roster.get(decorated.id) || {}), ...decorated, online: true});
      this.discovery?.markPaired(decorated.id, true);
      this.emitEvent({type: 'device', device: decorated});
      this.log(`Sessão segura estabelecida com ${decorated.name} (${decorated.ip})`);
      // Estado dos módulos e lista de comandos são autoritativos do backend.
      void session.send({t: 'module:state', modules: this.store.modules}).catch(() => undefined);
      // MAC/IP/broadcast ficam disponíveis no celular para o Wake-on-LAN mesmo
      // com este PC suspenso ou desligado.
      void this.sendPowerInfoTo(session);
      const commands = this.store.commands;
      if (commands.length > 0) {
        void session.send({t: 'commands:list', commands}).catch(() => undefined);
      }
      void this.evaluateAutomations('wifi_connected', {deviceId: decorated.id, name: decorated.name});
    });

    session.on('paired', ({device}) => {
      const decorated = this.decorate({...device, paired: true});
      this.pendingPairing.delete(decorated.id);
      this.sessions.set(decorated.id, session);
      this.discovery?.markPaired(decorated.id, true);
      this.emitEvent({type: 'pairing:accepted', device: decorated});
      this.log(`Pareamento concluído com ${decorated.name}`);
    });

    session.on('pairing:request', ({device, code}) => {
      this.pendingPairing.set(device.id, session);
      this.emitEvent({
        type: 'pairing:incoming',
        device: this.decorate({...device, paired: false, pin: code}),
        code,
      });
      this.log(
        `Código de verificação ${code} gerado com ${device.name} (${device.ip}) — confirme nos dois aparelhos`
      );
    });

    session.on('pairing:rejected', ({device, reason}) => {
      this.emitEvent({type: 'pairing:rejected', device: this.decorate(device), reason});
    });

    session.on('pairing:required', ({device, reason}) => {
      this.log(`${device.name} exige pareamento: ${reason}`);
    });

    // Roteador único das ações executáveis: executa, responde com ACK e publica o resultado.
    session.on('action', (payload) => {
      void this.handleRemoteAction(session, payload);
    });

    session.on('ack', (ack) => {
      this.emitEvent({
        type: 'action:ack',
        module: ack.module,
        action: ack.action,
        ok: ack.ok,
        result: ack.result,
        error: ack.error,
        device: this.decorate(ack.device),
      });
    });

    session.on('modules', ({modules}) => {
      this.emitEvent({type: 'modules:remote', modules});
    });

    session.on('power:info', ({info, device}) => {
      if (!info) return;
      this.emitEvent({type: 'power:info:remote', info, device: this.decorate(device)});
    });

    session.on('clipboard', ({text, id}) => {
      this.gateInbound(session, id, 'clipboard', () => {
        this.host.writeClipboard(text);
        this.emitEvent({type: 'clipboard', text});
        this.log(`Clipboard recebido: ${text.length} caractere(s)`);
        void session.sendAck({id, module: 'clipboard', action: 'write'});
      });
    });

    session.on('url', ({url, id}) => {
      this.gateInbound(session, id, 'files', () => {
        if (/^https?:\/\//i.test(url)) this.host.openUrl(url);
        this.emitEvent({type: 'url', url});
        this.log(`Link recebido e aberto: ${url}`);
        void session.sendAck({id, module: 'files', action: 'open-url'});
      });
    });

    session.on('alarm', ({durationMs, device, id}) => {
      this.gateInbound(session, id, 'findDevice', () => {
        const played = system.playAlarm(durationMs);
        this.host.notify('Pad2PS Connect', `Alarme remoto de ${device.name}`);
        this.emitEvent({type: 'alarm', device: this.decorate(device), durationMs});
        this.log(`Alarme acionado por ${device.name} (${played.backend || played.error || 'sem áudio'})`);
        void session.sendAck({id, module: 'findDevice', action: 'alarm', ok: Boolean(played.ok), result: played});
      });
    });

    session.on('alarm:stop', () => {
      system.stopAlarm();
      this.emitEvent({type: 'alarm:stop'});
    });

    session.on('media:state', ({state}) => {
      if (state) this.emitEvent({type: 'media:state', state});
    });

    session.on('notification', (payload) => {
      const {app, sender, message} = payload;
      if (!this.isModuleEnabled('notifications')) return;
      this.host.notify(app || sender || 'Notificação', message);
      this.emitEvent({
        type: 'notification',
        app,
        sender,
        message,
        notifId: payload.notifId || '',
        packageName: payload.package || '',
        actions: Array.isArray(payload.actions) ? payload.actions : [],
        canReply: Boolean(payload.canReply),
        device: this.decorate(payload.device),
      });
      this.log(`Notificação de ${app || sender}: ${message}`);
    });

    session.on('call', ({state, number}) => {
      if (!this.isModuleEnabled('notifications')) return;
      this.emitEvent({type: 'call', state, number});
      this.log(
        state === 'ringing'
          ? `Chamada recebida${number ? ` de ${number}` : ''}`
          : `Chamada ${state}${number ? ` (${number})` : ''}`
      );
      if (state === 'ringing') {
        void system.pauseMedia();
        void this.evaluateAutomations('call_received', {number, state});
      }
    });

    session.on('specs:request', () => {
      void this.sendSpecs(session);
    });
    session.on('specs', ({specs, device}) => {
      if (!specs) return;
      this.emitEvent({
        type: 'specs',
        scope: 'remote',
        deviceId: device.id,
        specs: {...specs, deviceId: device.id, deviceName: device.name, deviceType: device.deviceType, source: 'remote'},
      });
    });

    session.on('filedownload', ({path: requestedPath}) => {
      void this.sendFileByPath(session, requestedPath);
    });

    session.on('file:start', (payload) => {
      this.emitEvent({
        type: 'file:progress',
        transferId: payload.transferId,
        direction: payload.direction,
        name: payload.name,
        transferred: 0,
        total: payload.total,
      });
    });
    session.on('file:progress', (payload) => this.emitEvent({type: 'file:progress', ...payload}));
    session.on('file:received', ({name, path: destination, size}) => {
      this.emitEvent({type: 'file:received', name, path: destination, size});
      this.log(`Arquivo recebido (${specsLib.formatBytes(size) || `${size} B`}): ${destination}`);
    });
    session.on('log', (message) => this.log(message));

    session.on('close', (reason) => {
      const remoteId = session.remote ? session.remote.id : null;
      if (remoteId && this.sessions.get(remoteId) === session) this.sessions.delete(remoteId);
      if (reason && !/Sessão encerrada pelo par/.test(reason)) {
        this.log(`Conexão encerrada: ${reason}`);
      }
    });
  }

  connectSocket(ip, port) {
    return new Promise((resolve, reject) => {
      if (!ip || !port) {
        reject(new Error('Endereço do dispositivo desconhecido. Faça uma nova varredura de rede.'));
        return;
      }
      const socket = net.connect({host: ip, port});
      const timer = setTimeout(() => {
        socket.destroy();
        reject(
          new Error(
            `Tempo esgotado ao conectar em ${ip}:${port}. Verifique se os dois aparelhos estão na mesma rede Wi-Fi e se o firewall libera a porta ${port} (TCP).`
          )
        );
      }, 8000);
      if (timer.unref) timer.unref();
      socket.once('connect', () => {
        clearTimeout(timer);
        socket.removeAllListeners('error');
        resolve(socket);
      });
      socket.once('error', (error) => {
        clearTimeout(timer);
        reject(
          new Error(
            `Não foi possível conectar em ${ip}:${port} (${error.message}). Confira o Wi-Fi, o IP do outro aparelho e o firewall na porta ${port}/TCP.`
          )
        );
      });
    });
  }

  waitReady(session, timeoutMs) {
    if (session.isReady) return Promise.resolve(session.remoteDevice());
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Tempo esgotado aguardando confirmação do dispositivo'));
      }, timeoutMs);

      const cleanup = () => {
        clearTimeout(timer);
        session.off('ready', onReady);
        session.off('close', onClose);
      };
      const onReady = (payload) => {
        cleanup();
        resolve(payload.device);
      };
      const onClose = (reason) => {
        cleanup();
        reject(new Error(reason || 'Conexão encerrada pelo dispositivo'));
      };

      session.once('ready', onReady);
      session.once('close', onClose);
    });
  }

  /* ---------------- pairing ---------------- */

  /**
   * Abre a sessão de pareamento (SAS). Retorna assim que o código é derivado;
   * a conclusão depende da confirmação nos dois aparelhos.
   * `ip`/`port` permitem parear com um destino lido do QR Code, mesmo sem anúncio UDP.
   */
  async pair({deviceId, ip, port, pairToken}) {
    if (!deviceId) throw new Error('Dispositivo inválido');

    // Já existe uma solicitação pendente deste dispositivo? Reabre a mesma sessão
    // (mesmo código) em vez de abrir uma segunda conexão.
    const pending = this.pendingPairing.get(deviceId);
    if (pending && !pending.closed && pending.state === 'pending-pair') {
      const device = this.decorate({...pending.remoteDevice(), paired: false, pin: pending.pairCode});
      this.emitEvent({type: 'pairing:incoming', device, code: pending.pairCode});
      this.log(`Solicitação de pareamento de ${device.name} já está aberta — reaproveitando a sessão`);
      return {ok: true, pending: true};
    }

    if (this.store.getPaired(deviceId)) {
      const session = await this.ensureSession(deviceId);
      return {ok: true, device: this.decorate(session.remoteDevice())};
    }

    let peer = this.roster.get(deviceId) || this.discovery?.get(deviceId) || null;
    if (!peer && ip && port) {
      peer = {
        id: deviceId,
        name: deviceId,
        deviceType: 'mobile',
        kind: 'phone',
        os: '',
        ip,
        port: Number(port),
        fingerprint: '',
        battery: null,
        charging: false,
        paired: false,
        online: true,
      };
      this.roster.set(deviceId, peer);
    }
    if (!peer) {
      throw new Error('Dispositivo não está anunciando na rede. Verifique o Wi-Fi e faça nova varredura.');
    }
    if (ip && port && (peer.ip !== ip || Number(peer.port) !== Number(port))) {
      peer = {...peer, ip, port: Number(port)};
      this.roster.set(deviceId, peer);
    }

    const socket = await this.connectSocket(peer.ip, peer.port);
    const session = new LanSession(socket, {
      role: 'initiator',
      identity: this.currentIdentity(),
      store: this.store,
      downloadsDir: this.downloadsDir,
      mode: 'pair',
      targetId: deviceId,
      pairToken: typeof pairToken === 'string' ? pairToken : '',
      isModuleEnabled: (moduleId) => this.isModuleEnabled(moduleId),
      log: (message) => this.log(message),
    });
    this.wireSession(session);

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('O dispositivo não respondeu ao pedido de pareamento'));
      }, 15_000);
      const cleanup = () => {
        clearTimeout(timer);
        session.off('pairing:request', onCode);
        session.off('close', onClose);
      };
      const onCode = () => {
        cleanup();
        resolve();
      };
      const onClose = (reason) => {
        cleanup();
        reject(new Error(reason || 'Conexão encerrada pelo dispositivo'));
      };
      session.once('pairing:request', onCode);
      session.once('close', onClose);
    });

    return {ok: true, pending: true};
  }

  async acceptPairing({deviceId}) {
    const session = this.pendingPairing.get(deviceId);
    if (!session) throw new Error('Nenhuma solicitação pendente deste dispositivo');
    session.acceptPairing();
    const device = await this.waitReady(session, NET.PAIR_TIMEOUT_MS + 5000);
    this.pendingPairing.delete(device.id);
    this.sessions.set(device.id, session);
    this.discovery?.markPaired(device.id, true);
    const decorated = this.decorate({...device, paired: true});
    this.emitEvent({type: 'pairing:accepted', device: decorated});
    return {ok: true, device: decorated};
  }

  rejectPairing({deviceId}) {
    const session = this.pendingPairing.get(deviceId);
    this.pendingPairing.delete(deviceId);
    if (session) session.rejectPairing('Recusado pelo usuário');
  }

  /**
   * Endereço local usado no QR Code: IP real da interface Wi-Fi/LAN (nunca
   * 127.0.0.1 nem bridges virtuais), porta TCP ativa, identidade e pairToken.
   */
  localEndpoint() {
    return {
      ip: preferredLocalAddress(),
      port: this.port,
      deviceId: this.store.identity.id,
      deviceName: this.deviceName,
      pairToken: this.pairToken,
    };
  }

  unpair({deviceId}) {
    this.store.removePaired(deviceId);
    const session = this.sessions.get(deviceId);
    if (session) session.destroy(new Error('Dispositivo removido do pareamento'));
    this.sessions.delete(deviceId);
    this.discovery?.markPaired(deviceId, false);
    const device = this.roster.get(deviceId);
    if (device) this.roster.set(deviceId, {...device, paired: false});
    this.log(`Pareamento removido${device ? `: ${device.name}` : ''}`);
    return {ok: true};
  }

  /* ---------------- sessions ---------------- */

  async ensureSession(deviceId) {
    const existing = this.sessions.get(deviceId);
    if (existing && !existing.closed && existing.isReady) return existing;

    const peer = this.roster.get(deviceId) || this.discovery?.get(deviceId);
    if (!peer) {
      throw new Error('Dispositivo offline. Atualize a varredura de rede local.');
    }
    if (!this.store.getPaired(deviceId)) {
      throw new Error('Dispositivo não pareado. Pareie com PIN antes de enviar dados.');
    }

    const socket = await this.connectSocket(peer.ip, peer.port);
    const session = new LanSession(socket, {
      role: 'initiator',
      identity: this.currentIdentity(),
      store: this.store,
      downloadsDir: this.downloadsDir,
      mode: 'trusted',
      targetId: deviceId,
      isModuleEnabled: (moduleId) => this.isModuleEnabled(moduleId),
      log: (message) => this.log(message),
    });
    this.wireSession(session);
    await this.waitReady(session, 12_000);
    this.sessions.set(deviceId, session);
    this.store.upsertPaired({...this.store.getPaired(deviceId), lastIp: peer.ip});
    return session;
  }

  async scan(timeoutMs = 3000) {
    if (!this.discovery) return [];
    const devices = await this.discovery.scan(timeoutMs);
    devices.forEach((device) => {
      const decorated = this.decorate(device);
      this.roster.set(decorated.id, decorated);
    });
    this.log(`Varredura UDP concluída: ${devices.length} dispositivo(s) na rede local`);
    return this.listDevices();
  }

  async ping({deviceId}) {
    const session = await this.ensureSession(deviceId);
    const latencyMs = await session.ping();
    const device = this.decorate({...session.remoteDevice(), latencyMs});
    this.emitEvent({type: 'ping', device, latencyMs});
    return {latencyMs};
  }

  async ring({deviceId, durationMs = 20_000}) {
    const session = await this.ensureSession(deviceId);
    await session.send({t: 'alarm', durationMs});
    this.log(`Alarme enviado para ${session.remote?.name || deviceId}`);
    return {ok: true};
  }

  stopRing() {
    this.sessions.forEach((session) => {
      if (session.isReady) void session.send({t: 'alarm:stop'}).catch(() => undefined);
    });
  }

  /**
   * Envia um tipo de ação para o dispositivo pareado respeitando o gate do módulo.
   * Ações executáveis aguardam ACK; mensagens de dados (clipboard/url/download) vão direto.
   * @returns {Promise<{ok:boolean, module:string, result?:any, error?:string}>}
   */
  async sendText({deviceId, kind, text, value}) {
    const frames = {
      clipboard: {type: 'clipboard', fields: {text: String(text || '')}},
      url: {type: 'url', fields: {url: String(text || '')}},
      input: {type: 'input', fields: {text: String(text || '')}},
      command: {type: 'command', fields: {command: String(text || '')}},
      media: {type: 'media', fields: {action: String(text || ''), value: Number(value) || 0}},
      shortcut: {type: 'shortcut', fields: {action: String(text || '')}},
      slide: {type: 'slide', fields: {value: Number(value) || Number(text) || 0}},
      sms: {type: 'sms', fields: {text: String(text || '')}},
      filedownload: {type: 'filedownload', fields: {path: String(text || '')}},
    };
    const frame = frames[kind];
    if (!frame) throw new Error(`Tipo de mensagem desconhecido: ${kind}`);

    const moduleId = moduleForType(frame.type);
    if (!this.isModuleEnabled(moduleId)) {
      throw new Error(`Módulo desativado neste dispositivo: ${moduleId}`);
    }

    const session = await this.ensureSession(deviceId);
    if (ACTION_TYPES.has(frame.type)) {
      const ack = await session.sendAction({type: frame.type, module: moduleId, fields: frame.fields});
      if (!ack.ok) {
        this.log(`Ação "${frame.type}" recusada pelo par: ${ack.error || 'erro desconhecido'}`);
      }
      return ack;
    }
    await session.send({t: frame.type, ...frame.fields});
    return {ok: true, module: moduleId, result: null, error: ''};
  }

  async sendFiles({deviceId, files}) {
    const session = await this.ensureSession(deviceId);
    const list = Array.isArray(files) ? files : [];
    const transferIds = [];
    for (const file of list) {
      let buffer = null;
      const name = String(file.name || (file.path ? path.basename(file.path) : 'arquivo'));
      if (typeof file.data === 'string' && file.data.length > 0) {
        buffer = Buffer.from(file.data, 'base64');
      } else if (file.path) {
        if (!fs.existsSync(file.path)) {
          this.log(`Arquivo não encontrado: ${file.path}`);
          continue;
        }
      } else {
        continue;
      }
      const size = buffer ? buffer.length : Number(file.size) || fs.statSync(file.path).size;
      const result = await session.sendFile({name, size, filePath: buffer ? undefined : file.path, buffer});
      transferIds.push(result.transferId);
      this.log(`Envio concluído: ${name} (${specsLib.formatBytes(size) || `${size} B`})`);
    }
    return {transferIds};
  }

  async sendFileByPath(session, requestedPath) {
    try {
      const home = path.resolve(os.homedir());
      const expanded = String(requestedPath || '').replace(/^~(?=$|[\\/])/, home);
      const resolved = path.resolve(expanded);
      if (!resolved.startsWith(`${home}${path.sep}`)) {
        this.log(`Download remoto recusado (fora da pasta pessoal): ${resolved}`);
        return;
      }
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        this.log(`Download remoto: arquivo inexistente ${resolved}`);
        return;
      }
      const stat = fs.statSync(resolved);
      await session.sendFile({name: path.basename(resolved), size: stat.size, filePath: resolved});
    } catch (error) {
      this.log(`Falha no download remoto: ${error.message}`);
    }
  }

  /* ---------------- specs ---------------- */

  async getLocalSpecs() {
    if (this.specsCache && Date.now() - this.specsCacheAt < 15_000) return this.specsCache;
    const specs = await specsLib.getLocalSpecs({
      deviceName: this.deviceName,
      deviceType: this.deviceType,
      display: this.display,
    });
    specs.deviceId = this.store.identity.id;
    this.specsCache = specs;
    this.specsCacheAt = Date.now();
    return specs;
  }

  async sendSpecs(session) {
    try {
      const specs = await this.getLocalSpecs();
      await session.send({t: 'specs', specs});
    } catch (error) {
      this.log(`Falha ao enviar especificações: ${error.message}`);
    }
  }

  async requestRemoteSpecs({deviceId}) {
    const session = await this.ensureSession(deviceId);
    const specs = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('O dispositivo não respondeu com as especificações'));
      }, 8000);
      const cleanup = () => {
        clearTimeout(timer);
        session.off('specs', onSpecs);
      };
      const onSpecs = ({specs: payload}) => {
        cleanup();
        resolve(payload);
      };
      session.once('specs', onSpecs);
      session.send({t: 'specs:request'}).catch((error) => {
        cleanup();
        reject(error);
      });
    });
    const remote = session.remoteDevice();
    return {
      ...specs,
      deviceId: remote.id,
      deviceName: remote.name,
      deviceType: remote.deviceType,
      source: 'remote',
    };
  }

  /* ---------------- clipboard ---------------- */

  setClipboardSync(enabled) {
    this.clipboardSyncEnabled = Boolean(enabled);
    this.log(`Sincronização automática de clipboard ${enabled ? 'ativada' : 'desativada'}`);
    return {ok: true};
  }

  hasReadySessions() {
    for (const session of this.sessions.values()) {
      if (session.isReady && !session.closed) return true;
    }
    return false;
  }

  broadcastClipboard(text) {
    const payload = String(text || '');
    if (!payload.trim()) return;
    this.sessions.forEach((session) => {
      if (session.isReady && !session.closed) {
        void session.send({t: 'clipboard', text: payload}).catch(() => undefined);
      }
    });
  }

  /* ---------------- gerenciamento de módulos ---------------- */

  isModuleEnabled(moduleId) {
    if (!moduleId) return true;
    return this.store.modules[moduleId] !== false;
  }

  getModules() {
    return {...this.store.modules};
  }

  setModules(partial) {
    const modules = this.store.setModules(partial);
    this.sessions.forEach((session) => {
      if (session.isReady && !session.closed) {
        void session.send({t: 'module:state', modules}).catch(() => undefined);
      }
    });
    this.emitEvent({type: 'modules:updated', modules});
    this.log(
      `Módulos ativos: ${
        Object.entries(modules)
          .filter(([, enabled]) => enabled)
          .map(([id]) => id)
          .join(', ') || 'nenhum'
      }`
    );
    return modules;
  }

  /** Recusa pacotes de módulos desativados, respondendo ACK com erro explícito. */
  gateInbound(session, id, moduleId, run) {
    if (this.isModuleEnabled(moduleId)) {
      run();
      return;
    }
    this.log(`Pacote do módulo ${moduleId} recusado: desativado neste dispositivo`);
    this.emitEvent({type: 'module:blocked', module: moduleId});
    void session.sendAck({id, module: moduleId, ok: false, error: 'module_disabled'});
  }

  /* ---------------- ações remotas com ACK ---------------- */

  async handleRemoteAction(session, {id, type, message, device}) {
    const moduleId = moduleForType(type) || '';
    if (!this.isModuleEnabled(moduleId)) {
      void session.sendAck({id, module: moduleId, action: type, ok: false, error: 'module_disabled'});
      this.log(`Ação ${type} recusada: módulo ${moduleId} desativado`);
      return;
    }

    const ack = {id, module: moduleId, action: type, ok: true, result: null, error: ''};
    try {
      switch (type) {
        case 'command': {
          const command = String(message.command || '');
          if (!this.store.settings.allowRemoteCommands) {
            ack.ok = false;
            ack.error = 'commands_disabled';
            this.log('Comando remoto recusado: execução desativada em lan-identity.json');
            break;
          }
          const result = await system.runCommand(command);
          ack.ok = result.ok;
          ack.result = {
            code: result.code,
            stdout: String(result.stdout || '').slice(0, 8000),
            stderr: String(result.stderr || '').slice(0, 8000),
          };
          this.emitEvent({
            type: 'command:result',
            command,
            code: result.code,
            stdout: ack.result.stdout,
            stderr: ack.result.stderr,
            ok: result.ok,
            device: this.decorate(device),
          });
          this.log(`Comando remoto de ${device.name}: ${command} → exit ${result.code}`);
          break;
        }

        case 'media': {
          const action = String(message.action || '');
          const value = Number(message.value) || 0;
          const result =
            action === 'state' ? await system.mediaState() : await system.mediaControl(action, value);
          ack.ok = result.ok !== false;
          ack.result = result;
          ack.error = ack.ok ? '' : String(result.error || 'media_failed');
          this.emitEvent({type: 'media:control', action, value, ok: ack.ok});
          const state = await system.mediaState();
          this.emitEvent({type: 'media:state', state});
          this.log(`Mídia remota (${device.name}): ${action}${ack.ok ? '' : ` falhou (${ack.error})`}`);
          break;
        }

        case 'input': {
          const result = await system.typeText(message.text);
          ack.ok = Boolean(result.ok);
          ack.result = result;
          ack.error = result.ok ? '' : String(result.error || 'input_failed');
          this.log(`Texto remoto (${device.name}): ${ack.ok ? 'digitado' : `falhou (${result.error})`}`);
          break;
        }

        case 'shortcut': {
          const result = await system.sendShortcut(message.action);
          ack.ok = Boolean(result.ok);
          ack.result = result;
          ack.error = result.ok ? '' : String(result.error || 'shortcut_failed');
          this.log(`Atalho remoto (${device.name}): ${message.action} → ${ack.ok ? 'ok' : ack.error}`);
          break;
        }

        case 'slide': {
          const value = Number(message.value) || 0;
          const result = await system.sendShortcut(value >= 0 ? 'slide_next' : 'slide_prev');
          ack.ok = Boolean(result.ok);
          ack.result = result;
          ack.error = result.ok ? '' : String(result.error || 'slide_failed');
          this.emitEvent({type: 'slide', value});
          this.log(`Apresentação remota: slide ${value} → ${ack.ok ? 'ok' : ack.error}`);
          break;
        }

        case 'sms': {
          // O envio de SMS só existe no Android; no PC a mensagem é registrada para resposta manual.
          const text = String(message.text || '');
          this.emitEvent({type: 'sms', text});
          ack.ok = false;
          ack.error = 'sms_requires_phone';
          this.log(`SMS recebido: ${text.slice(0, 120)} (envio exige o Android)`);
          break;
        }

        case 'task:list': {
          const result = await system.listProcesses();
          ack.ok = result.ok !== false;
          ack.result = {
            platform: result.platform || process.platform,
            processes: Array.isArray(result.processes) ? result.processes : [],
            total: Array.isArray(result.processes) ? result.processes.length : 0,
          };
          ack.error = ack.ok ? '' : String(result.error || 'task_list_failed');
          this.emitEvent({type: 'task:list', total: ack.result.total, device: this.decorate(device)});
          break;
        }

        case 'task:kill': {
          const pid = Number(message.pid) || 0;
          const force = Boolean(message.force);
          const result = await system.killProcess(pid, force);
          ack.ok = Boolean(result.ok);
          ack.result = result;
          ack.error = ack.ok ? '' : String(result.error || 'task_kill_failed');
          this.emitEvent({type: 'task:kill', pid, force, ok: ack.ok});
          this.log(
            `Processo ${pid} ${ack.ok ? 'encerrado' : 'não encerrado'} por ${device.name} (${
              force ? 'SIGKILL' : 'SIGTERM'
            })`
          );
          break;
        }

        case 'power:info': {
          const details = await system.networkDetails();
          ack.ok = true;
          ack.result = {...details, deviceName: this.deviceName, capturedAt: new Date().toISOString()};
          break;
        }

        case 'power:wol': {
          const result = await system.sendMagicPacket(message.mac, message.broadcast);
          ack.ok = Boolean(result.ok);
          ack.result = result;
          ack.error = ack.ok ? '' : String(result.error || 'wol_failed');
          this.log(`Magic Packet enviado por ${device.name} → ${message.mac || 'MAC ausente'}`);
          break;
        }

        case 'power:session': {
          const action = String(message.action || '');
          const minutes = Number(message.minutes) || 0;
          const result = await system.sessionControl(action, minutes);
          ack.ok = Boolean(result.ok);
          ack.result = {...result, minutes};
          ack.error = ack.ok ? '' : String(result.error || 'session_control_failed');
          this.emitEvent({type: 'power:session', action, minutes, ok: ack.ok});
          this.log(`Controle de sessão (${device.name}): ${action}${minutes ? ` em ${minutes} min` : ''}`);
          break;
        }

        case 'finder:torch': {
          ack.ok = false;
          ack.error = 'torch_requires_camera_device';
          this.log(`Lanterna remota recusada: este PC não expõe flash de câmera (${device.name})`);
          break;
        }

        case 'finder:alert': {
          const text = String(message.message || 'Alerta remoto do Pad2PS Connect');
          const played = system.playAlarm(Number(message.durationMs) || 15000);
          this.host.notify('PAD2PS · Alerta de localização', text);
          this.emitEvent({
            type: 'finder:alert',
            message: text,
            durationMs: Number(message.durationMs) || 15000,
            device: this.decorate(device),
          });
          ack.ok = true;
          ack.result = {message: text, sound: Boolean(played.ok), backend: played.backend || ''};
          this.log(`Alerta de localização de ${device.name}: ${text}`);
          break;
        }

        case 'audio:mixer': {
          const result = await system.audioStreams();
          ack.ok = result.ok !== false;
          ack.result = {streams: result.streams || [], backend: result.backend || ''};
          ack.error = ack.ok ? '' : String(result.error || 'audio_mixer_unavailable');
          this.emitEvent({type: 'audio:streams', streams: ack.result.streams});
          break;
        }

        case 'audio:stream': {
          const result = await system.setAudioStream(Number(message.index) || 0, {
            volume: typeof message.volume === 'number' ? message.volume : undefined,
            muted: typeof message.muted === 'boolean' ? message.muted : undefined,
          });
          ack.ok = Boolean(result.ok);
          ack.result = result;
          ack.error = ack.ok ? '' : String(result.error || 'audio_stream_failed');
          this.log(`Mixer remoto (${device.name}): fluxo ${message.index} ${ack.ok ? 'ajustado' : ack.error}`);
          break;
        }

        case 'rich:action': {
          ack.ok = false;
          ack.error = 'rich_action_requires_phone';
          this.log(`Ação de notificação recusada: este PC não hospeda as notificações (${device.name})`);
          break;
        }

        case 'fs:list': {
          const listing = await fsBrowser.list(message.path);
          ack.result = listing;
          this.log(`Navegador remoto (${device.name}): ${listing.entries.length} item(ns) em ${listing.path}`);
          break;
        }

        case 'fs:mkdir': {
          const created = await fsBrowser.mkdir({path: message.path, name: message.name});
          ack.result = created;
          this.log(`Pasta criada pelo celular: ${created.path}`);
          break;
        }

        case 'fs:rename': {
          const renamed = await fsBrowser.rename({path: message.path, name: message.name});
          ack.result = renamed;
          this.log(`Item renomeado pelo celular: ${renamed.from} → ${renamed.path}`);
          break;
        }

        case 'fs:delete': {
          const removed = await fsBrowser.remove({path: message.path});
          ack.result = removed;
          this.log(`Item excluído pelo celular: ${removed.path}`);
          break;
        }

        case 'fs:download': {
          const file = await fsBrowser.info({path: message.path});
          if (file.type === 'dir') {
            ack.ok = false;
            ack.error = 'nao_e_arquivo';
            break;
          }
          const transferId = await session.sendFile({
            name: file.name,
            size: file.size,
            filePath: file.path,
          });
          ack.result = {transferId, ...file};
          this.log(`Arquivo enviado ao celular: ${file.name} (${file.size} bytes)`);
          break;
        }

        case 'audio:start': {
          const host = String(
            (typeof session.remoteAddress === 'function' && session.remoteAddress()) ||
              (session.socket && session.socket.remoteAddress) ||
              ''
          ).replace(/^::ffff:/, '');
          const result = streaming.startAudioCapture({
            host,
            quality: String(message.quality || 'low'),
            monitor: String(message.monitor || ''),
          });
          ack.ok = Boolean(result.ok);
          ack.result = result;
          ack.error = result.ok ? '' : String(result.error || 'audio_capture_failed');
          this.emitEvent({type: 'stream:audio', status: streaming.audioStatus()});
          this.log(
            result.ok
              ? `Áudio do sistema transmitido para ${device.name} (${result.host}:${result.port})`
              : `Transmissão de áudio recusada: ${result.error}`
          );
          break;
        }

        case 'audio:stop': {
          streaming.stopAudioCapture();
          ack.result = streaming.audioStatus();
          this.emitEvent({type: 'stream:audio', status: ack.result});
          this.log(`Transmissão de áudio encerrada (${device.name})`);
          break;
        }

        case 'audio:stats': {
          ack.result = streaming.audioStatus();
          break;
        }

        case 'rtc:audio':
        case 'rtc:camera':
        case 'rtc:screen': {
          // Sinalização WebRTC: o Desktop apenas repassa ao próprio renderer, que
          // mantém o RTCPeerConnection (aspecto de mídia fica fora do barramento).
          this.emitEvent({
            type: 'rtc:signal',
            module: moduleId,
            device: device || null,
            signal: message.signal && typeof message.signal === 'object' ? message.signal : {},
          });
          ack.result = {relayed: true};
          break;
        }

        case 'pointer:click': {
          const moved = await streaming.pointerAction({
            x: Number(message.x) || 0,
            y: Number(message.y) || 0,
            kind: String(message.kind || 'click'),
            button: Number(message.button) || 1,
          });
          ack.ok = Boolean(moved.ok);
          ack.result = moved;
          ack.error = moved.ok ? '' : String(moved.error || 'pointer_failed');
          break;
        }

        default:
          ack.ok = false;
          ack.error = 'unsupported_type';
          break;
      }
    } catch (error) {
      ack.ok = false;
      ack.error = error.message;
    }
    void session.sendAck(ack);
  }

  /* ---------------- Fase 3: streaming e arquivos ---------------- */

  /**
   * Controle local dos recursos de streaming (o renderer chama via IPC).
   * Ações de mídia do peer usam `moduleAction` e passam pelo gate de módulos.
   */
  async streamControl({action, host = '', quality = 'low', monitor = '', x = 0, y = 0, kind = 'click'} = {}) {
    switch (String(action || '')) {
      case 'audio-start': {
        const result = streaming.startAudioCapture({host, quality, monitor});
        this.emitEvent({type: 'stream:audio', status: streaming.audioStatus()});
        this.log(
          result.ok
            ? `Áudio do sistema → ${host}:${result.port} (${result.quality}, ${result.sampleRate} Hz)`
            : `Falha ao capturar áudio: ${result.error}`
        );
        return result;
      }
      case 'audio-stop': {
        const status = streaming.stopAudioCapture();
        this.emitEvent({type: 'stream:audio', status});
        this.log('Transmissão de áudio encerrada neste PC');
        return {ok: true, ...status};
      }
      case 'audio-status':
        return streaming.audioStatus();
      case 'virtual-mic': {
        const result = await streaming.ensureVirtualMic();
        this.log(result.ok ? `Microfone virtual pronto: ${result.source}` : `Microfone virtual: ${result.error}`);
        return result;
      }
      case 'v4l2-status':
        return streaming.v4l2Status();
      case 'pointer':
        return streaming.pointerAction({x, y, kind});
      default:
        return {ok: false, error: 'acao_desconhecida'};
    }
  }

  /* ---------------- automações por contexto ---------------- */

  getAutomations() {
    return this.store.automations;
  }

  setAutomations(rules) {
    const saved = this.store.setAutomations(rules);
    this.emitEvent({type: 'automations:updated', rules: saved});
    this.log(
      `Automações salvas: ${saved.filter((rule) => rule && rule.enabled !== false).length} ativa(s)`
    );
    return saved;
  }

  async runAutomationAction(actionKey, context) {
    switch (String(actionKey || '')) {
      case 'pause_media':
        return system.pauseMedia();
      case 'desktop_alert':
        this.host.notify(
          'Pad2PS Connect',
          context && context.message ? String(context.message) : 'Automação disparada'
        );
        return {ok: true};
      case 'sync_clipboard': {
        const text = await this.host.readClipboard();
        if (text) this.broadcastClipboard(text);
        return {ok: Boolean(text)};
      }
      case 'mute_volume':
        return system.setMuted(true);
      case 'open_launcher':
        this.host.openLauncher();
        return {ok: true};
      default:
        return {ok: false, error: `acao_desconhecida:${actionKey}`};
    }
  }

  /** Avalia as regras ativas do gatilho e executa as ações reais correspondentes. */
  async evaluateAutomations(triggerKey, context = {}) {
    if (!this.isModuleEnabled('automations')) return [];
    const rules = this.store.automations.filter(
      (rule) => rule && rule.enabled !== false && String(rule.triggerKey) === String(triggerKey)
    );
    const executed = [];
    for (const rule of rules) {
      const result = await this.runAutomationAction(rule.actionKey, context);
      const ok = result ? result.ok !== false : true;
      executed.push({ruleId: rule.id, triggerKey, actionKey: rule.actionKey, ok});
      this.emitEvent({
        type: 'automation:triggered',
        ruleId: rule.id,
        triggerKey,
        actionKey: rule.actionKey,
        ok,
      });
      this.log(
        `Automação "${triggerKey} → ${rule.actionKey}" ${
          ok ? 'executada' : `falhou (${result && result.error})`
        }`
      );
    }
    return executed;
  }

  /* ---------------- comandos cadastrados ---------------- */

  getCommands() {
    return this.store.commands;
  }

  setCommands(commands) {
    const saved = this.store.setCommands(commands);
    this.sessions.forEach((session) => {
      if (session.isReady && !session.closed) {
        void session.send({t: 'commands:list', commands: saved}).catch(() => undefined);
      }
    });
    this.emitEvent({type: 'commands:updated', commands: saved});
    this.log(`Lista de comandos sincronizada: ${saved.length} item(ns)`);
    return saved;
  }

  /* ---------------- ações de módulos da Fase 2 ---------------- */

  /** Envia o endereço de rede local ao par (Wake-on-LAN). */
  async sendPowerInfoTo(session) {
    try {
      const details = await system.networkDetails();
      await session.send({t: 'power:info', ...details, deviceName: this.deviceName, capturedAt: new Date().toISOString()});
    } catch {
      // Sem interface de rede detectável: o celular ainda pode informar o MAC manualmente.
    }
  }

  /** MAC/IP/broadcast deste PC (mostrados na UI e usados no Wake-on-LAN). */
  async localPowerInfo() {
    const details = await system.networkDetails();
    return {...details, deviceName: this.deviceName};
  }

  /**
   * Executa uma ação de módulo no dispositivo pareado e devolve o ACK real.
   * O gate é avaliado nos dois lados: aqui (módulo local) e no par.
   */
  async moduleAction({deviceId, type, fields, timeoutMs} = {}) {
    const moduleId = moduleForType(type);
    if (!moduleId) throw new Error(`Tipo de ação desconhecido: ${type}`);
    if (!this.isModuleEnabled(moduleId)) {
      throw new Error(`Módulo desativado neste dispositivo: ${moduleId}`);
    }
    const session = await this.ensureSession(deviceId);
    const ack = await session.sendAction({
      type,
      module: moduleId,
      fields: fields && typeof fields === 'object' ? fields : {},
      timeoutMs: Number(timeoutMs) || 15_000,
    });
    if (!ack.ok) this.log(`Ação "${type}" recusada pelo par: ${ack.error || 'erro desconhecido'}`);
    return ack;
  }

  /** Executa no Android a ação rápida de uma notificação (ou a dispensa nos dois aparelhos). */
  async sendRichAction({deviceId, notifId, packageName, actionIndex = 0, replyText = ''}) {
    const ack = await this.moduleAction({
      deviceId,
      type: 'rich:action',
      fields: {
        notifId: String(notifId || ''),
        package: String(packageName || ''),
        actionIndex: Number(actionIndex) || 0,
        replyText: String(replyText || ''),
      },
    });
    this.log(
      `Ação de notificação ${actionIndex < 0 ? 'dispensada' : 'executada'} no Android${
        ack.ok ? '' : ` (${ack.error})`
      }`
    );
    return ack;
  }

  /* ---------------- mídia ---------------- */

  async mediaState() {
    const state = await system.mediaState();
    this.emitEvent({type: 'media:state', state});
    return state;
  }

}

module.exports = {LanService};
