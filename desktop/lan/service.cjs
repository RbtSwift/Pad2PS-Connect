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
  constructor({userDataDir, downloadsDir}) {
    super();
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
      await new Promise((resolve) => this.server.close(() => resolve()));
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

    session.on('clipboard', ({text}) => this.emitEvent({type: 'clipboard', text}));
    session.on('url', ({url}) => this.emitEvent({type: 'url', url}));
    session.on('alarm', ({durationMs, device}) => {
      this.emitEvent({type: 'alarm', device: this.decorate(device), durationMs});
      this.log(`Alarme acionado por ${device.name}`);
    });
    session.on('alarm:stop', () => this.emitEvent({type: 'alarm:stop'}));

    session.on('input', ({text}) => {
      void this.typeRemoteText(text);
    });
    session.on('shortcut', ({action}) => {
      void this.runShortcut(action);
    });
    session.on('media', ({action, value}) => {
      void this.runMedia(action, value);
    });
    session.on('command', ({command, device}) => {
      void this.runRemoteCommand(command, device);
    });
    session.on('sms', ({text}) => {
      this.emitEvent({type: 'sms', text});
      this.log(`Mensagem recebida do celular: ${text}`);
    });

    session.on('notification', ({app, sender, message}) => {
      this.emitEvent({type: 'notification', app, sender, message});
      this.log(`Notificação de ${app || sender}: ${message}`);
    });

    session.on('call', ({state, number}) => {
      this.emitEvent({type: 'call', state, number});
      this.log(
        state === 'ringing'
          ? `Chamada recebida${number ? ` de ${number}` : ''}`
          : `Chamada ${state}${number ? ` (${number})` : ''}`
      );
    });
    session.on('slide', ({value}) => this.log(`Apresentação remota: slide ${value}`));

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

  async sendText({deviceId, kind, text, value}) {
    const session = await this.ensureSession(deviceId);
    switch (kind) {
      case 'clipboard':
        await session.send({t: 'clipboard', text: String(text || '')});
        return {ok: true};
      case 'url':
        await session.send({t: 'url', url: String(text || '')});
        return {ok: true};
      case 'input':
        await session.send({t: 'input', text: String(text || '')});
        return {ok: true};
      case 'command':
        await session.send({t: 'command', command: String(text || '')});
        return {ok: true};
      case 'media':
        await session.send({t: 'media', action: String(text || ''), value: Number(value) || 0});
        return {ok: true};
      case 'shortcut':
        await session.send({t: 'shortcut', action: String(text || '')});
        return {ok: true};
      case 'slide':
        await session.send({t: 'slide', value: Number(value) || Number(text) || 0});
        return {ok: true};
      case 'sms':
        await session.send({t: 'sms', text: String(text || '')});
        return {ok: true};
      case 'filedownload':
        await session.send({t: 'filedownload', path: String(text || '')});
        return {ok: true};
      default:
        throw new Error(`Tipo de mensagem desconhecido: ${kind}`);
    }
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

  /* ---------------- remote input / media ---------------- */

  async typeRemoteText(text) {
    const value = String(text || '');
    if (!value) return;
    if (process.platform === 'linux') {
      const result = await execArgs('xdotool', ['type', '--clearmodifiers', '--delay', '12', value], 8000);
      if (result.ok) {
        this.log(`Texto remoto digitado (${value.length} caracteres)`);
        return;
      }
    }
    this.emitEvent({type: 'clipboard', text: value});
    this.log('Texto remoto copiado para o clipboard local (xdotool ausente).');
  }

  async runShortcut(action) {
    const raw = String(action || '').toLowerCase();
    const keys = [
      {match: ['enter', '⏎', 'confirmar'], combo: 'Return'},
      {match: ['esc', 'cancelar'], combo: 'Escape'},
      {match: ['tab'], combo: 'Tab'},
      {match: ['backspace', 'apagar'], combo: 'BackSpace'},
      {match: ['espaço', 'space', 'play'], combo: 'space'},
      {match: ['copiar', 'copy'], combo: 'ctrl+c'},
      {match: ['colar', 'paste'], combo: 'ctrl+v'},
      {match: ['desfazer', 'undo'], combo: 'ctrl+z'},
      {match: ['refazer', 'redo'], combo: 'ctrl+shift+z'},
      {match: ['salvar', 'save'], combo: 'ctrl+s'},
      {match: ['fechar', 'close'], combo: 'alt+F4'},
      {match: ['volume +', 'volume up'], combo: 'XF86AudioRaiseVolume'},
      {match: ['volume -', 'volume down'], combo: 'XF86AudioLowerVolume'},
      {match: ['mudo', 'mute'], combo: 'XF86AudioMute'},
      {match: ['próxima', 'next'], combo: 'XF86AudioNext'},
      {match: ['anterior', 'prev'], combo: 'XF86AudioPrev'},
    ];
    const found = keys.find((entry) => entry.match.some((needle) => raw.includes(needle)));
    if (!found) {
      this.log(`Atalho remoto sem mapeamento: ${action}`);
      return;
    }
    const result = await execArgs('xdotool', ['key', '--clearmodifiers', found.combo], 5000);
    this.log(
      result.ok
        ? `Atalho remoto aplicado: ${found.combo}`
        : `Falha ao aplicar atalho (${found.combo}): instale xdotool`
    );
  }

  async runMedia(action, value) {
    const normalize = (name) => String(name || '').toLowerCase();
    const command = normalize(action);
    if (command === 'volume' || command === 'mute') {
      const target = command === 'mute' ? 'mute' : String(Math.max(0, Math.min(150, Number(value) || 0)) / 100);
      const wpctl = await execArgs('wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', target], 4000);
      if (wpctl.ok) {
        this.log(`Volume remoto ajustado: ${target}`);
        return;
      }
      const pactl = await execArgs(
        'pactl',
        command === 'mute' ? ['set-sink-mute', '@DEFAULT_SINK@', 'toggle'] : ['set-sink-volume', '@DEFAULT_SINK@', `${Math.round(Number(value) || 0)}%`],
        4000
      );
      this.log(pactl.ok ? 'Volume remoto ajustado' : 'Falha ao ajustar volume (wpctl/pactl ausentes)');
      return;
    }

    const map = {
      play: 'play-pause',
      pause: 'play-pause',
      prev: 'previous',
      next: 'next',
      seek: 'position',
    };
    const playerctlAction = map[command];
    if (!playerctlAction) {
      this.log(`Controle de mídia sem mapeamento: ${action}`);
      return;
    }
    const args = playerctlAction === 'position' ? ['position', String(Number(value) / 1_000_000)] : [playerctlAction];
    const result = await execArgs('playerctl', args, 5000);
    this.log(
      result.ok
        ? `Mídia remota: ${playerctlAction}`
        : 'Falha no controle de mídia (instale playerctl para MPRIS)'
    );
  }

  async runRemoteCommand(command, device) {
    if (!this.store.settings.allowRemoteCommands) {
      this.log(
        `Comando remoto de ${device.name} recusado: execução desativada por segurança (lan-identity.json -> settings.allowRemoteCommands).`
      );
      return;
    }
    const result = await execArgs('/bin/sh', ['-c', String(command || '')], 15_000);
    this.log(
      `Comando remoto de ${device.name}: ${String(command)} -> ${
        result.ok ? 'ok' : 'falhou'
      } ${result.stdout.trim().slice(0, 200)}`
    );
  }
}

module.exports = {LanService};
