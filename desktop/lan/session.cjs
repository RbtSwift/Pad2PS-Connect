'use strict';

/**
 * Sessão TCP do Pad2PS Connect: handshake autenticado, quadros cifrados,
 * arquivos em stream e mensagens de controle (ping, clipboard, alarme, specs).
 */

const {EventEmitter} = require('events');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const {NET} = require('./protocol.cjs');
const c = require('./crypto.cjs');
const {ACTION_TYPES} = require('./modules.cjs');

const MAX_BUFFER = 4 * 1024 * 1024;

function uniquePath(directory, fileName) {
  const parsed = path.parse(fileName);
  let candidate = path.join(directory, fileName);
  let index = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(directory, `${parsed.name} (${index})${parsed.ext}`);
    index += 1;
  }
  return candidate;
}

class LanSession extends EventEmitter {
  /**
   * @param {import('net').Socket} socket
   * @param {{role:'initiator'|'responder', identity:object, store:object, downloadsDir:string,
   *          mode?:'trusted'|'pair', targetId?:string, pairToken?:string,
   *          log?:(m:string)=>void}} options
   */
  constructor(socket, options) {
    super();
    this.socket = socket;
    this.role = options.role;
    this.identity = options.identity;
    this.store = options.store;
    this.downloadsDir = options.downloadsDir;
    this.mode = options.mode === 'pair' ? 'pair' : 'trusted';
    this.targetId = options.targetId || '';
    this.pairToken = typeof options.pairToken === 'string' ? options.pairToken : '';
    this.moduleGate =
      typeof options.isModuleEnabled === 'function' ? options.isModuleEnabled : () => true;
    this.log = options.log || (() => {});

    this.remote = null;
    this.key = null;
    this.transcript = null;
    this.ecdh = c.createEcdh();
    this.buffer = '';
    this.isReady = false;
    this.closed = false;
    this.state = 'handshake';
    this.pairCode = '';
    this.pairLocalAccepted = false;
    this.pairRemoteAccepted = false;
    this.pairTimer = null;

    this.incoming = new Map();
    this.outgoing = new Map();
    this.pingWaiters = new Map();
    /** ACKs pendentes de ações enviadas (id -> {resolve, reject, timer}). */
    this.actionWaiters = new Map();

    this.handshakeTimer = setTimeout(() => {
      if (!this.isReady) this.destroy(new Error('Tempo esgotado no handshake'));
    }, NET.HANDSHAKE_TIMEOUT_MS);
    if (this.handshakeTimer.unref) this.handshakeTimer.unref();

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this.onData(chunk));
    socket.on('error', (error) => this.destroy(error));
    socket.on('close', () => this.destroy(new Error('Conexão encerrada pelo par')));

    this.sendPlain(this.helloFrame());
  }

  /* ---------------- framing ---------------- */

  helloFrame() {
    const identity = this.identity;
    return {
      t: 'hello',
      app: NET.APP_TAG,
      v: NET.PROTOCOL_VERSION,
      role: this.role,
      id: identity.id,
      name: identity.name,
      deviceType: identity.deviceType,
      kind: identity.kind,
      os: identity.os,
      port: identity.port,
      fingerprint: identity.fingerprint,
      battery: identity.battery,
      charging: identity.charging,
      mode: this.mode,
      targetId: this.targetId,
      pub: this.ecdh.getPublicKey().toString('base64'),
    };
  }

  publicInfo() {
    const identity = this.identity;
    return {
      id: identity.id,
      name: identity.name,
      deviceType: identity.deviceType,
      kind: identity.kind,
      os: identity.os,
      port: identity.port,
      fingerprint: identity.fingerprint,
      battery: identity.battery ?? null,
      charging: Boolean(identity.charging),
      paired: true,
    };
  }

  sendPlain(frame) {
    if (this.closed) return Promise.reject(new Error('Sessão encerrada'));
    return this.writeLine(JSON.stringify(frame));
  }

  writeLine(line) {
    return new Promise((resolve, reject) => {
      if (this.closed) {
        reject(new Error('Sessão encerrada'));
        return;
      }
      const ok = this.socket.write(`${line}\n`, (error) => {
        if (error) reject(error);
      });
      if (ok) resolve();
      else this.socket.once('drain', resolve);
    });
  }

  send(message) {
    if (!this.isReady || !this.key) {
      return Promise.reject(new Error('Sessão ainda não autenticada'));
    }
    return this.writeLine(JSON.stringify(c.sealJson(this.key, message)));
  }

  onData(chunk) {
    this.buffer += chunk.toString('utf8');
    if (this.buffer.length > MAX_BUFFER) {
      this.destroy(new Error('Quadro acima do limite permitido'));
      return;
    }
    let index = this.buffer.indexOf('\n');
    while (index >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (line) this.onLine(line);
      index = this.buffer.indexOf('\n');
    }
  }

  onLine(line) {
    let frame;
    try {
      frame = JSON.parse(line);
    } catch {
      this.destroy(new Error('Quadro JSON inválido'));
      return;
    }

    if (frame && frame.enc === 1) {
      if (!this.key) {
        this.destroy(new Error('Quadro cifrado recebido antes da autenticação'));
        return;
      }
      let message;
      try {
        message = c.openJson(this.key, frame);
      } catch (error) {
        this.destroy(new Error(`Falha ao decifrar quadro: ${error.message}`));
        return;
      }
      this.handleMessage(message);
      return;
    }

    if (frame && typeof frame.t === 'string') {
      this.handleHandshakeFrame(frame);
      return;
    }

    this.destroy(new Error('Quadro sem tipo reconhecido'));
  }

  /* ---------------- handshake ---------------- */

  computeSessionKeys(peerPublicKeyB64) {
    const peerPublicKey = Buffer.from(String(peerPublicKeyB64 || ''), 'base64');
    if (peerPublicKey.length !== 65) {
      throw new Error('Chave pública do par inválida');
    }
    const myPublicKey = this.ecdh.getPublicKey();
    const shared = this.ecdh.computeSecret(peerPublicKey);
    const initiatorPub = this.role === 'initiator' ? myPublicKey : peerPublicKey;
    const responderPub = this.role === 'initiator' ? peerPublicKey : myPublicKey;
    this.key = c.deriveTrafficKey(shared, initiatorPub, responderPub);
    this.transcript = c.sessionTranscript({
      initiatorPub,
      responderPub,
      initiatorId: this.role === 'initiator' ? this.identity.id : this.remote.id,
      responderId: this.role === 'initiator' ? this.remote.id : this.identity.id,
    });
  }

  handleHandshakeFrame(frame) {
    switch (frame.t) {
      case 'hello': {
        if (this.remote) return;
        if (frame.app !== NET.APP_TAG || Number(frame.v) !== NET.PROTOCOL_VERSION) {
          this.destroy(new Error('Versão de protocolo incompatível'));
          return;
        }
        if (frame.id === this.identity.id) {
          this.destroy(new Error('Conexão com o próprio dispositivo'));
          return;
        }
        if (frame.mode === 'pair') this.mode = 'pair';
        if (this.mode === 'pair') this.state = 'requested';
        this.remote = {
          id: String(frame.id),
          name: String(frame.name || 'Dispositivo'),
          deviceType: frame.deviceType === 'mobile' ? 'mobile' : 'pc',
          kind: typeof frame.kind === 'string' ? frame.kind : 'desktop',
          os: String(frame.os || ''),
          port: Number(frame.port) || 0,
          fingerprint: String(frame.fingerprint || ''),
          battery: typeof frame.battery === 'number' ? frame.battery : null,
          charging: Boolean(frame.charging),
        };
        this.computeSessionKeys(frame.pub);
        this.afterHello();
        break;
      }

      case 'auth': {
        if (this.role !== 'responder' || !this.remote) return;
        const paired = this.store.getPaired(this.remote.id);
        if (!paired) {
          this.sendPlain({t: 'pair:required', reason: 'Dispositivo não pareado'})
            .catch(() => undefined)
            .finally(() => this.destroy(new Error('Dispositivo não pareado: solicite o pareamento')));
          return;
        }
        const expected = c.proofFor(paired.pairKey, this.transcript);
        if (!c.safeEqualHex(expected, String(frame.proof || ''))) {
          this.sendPlain({t: 'auth:failed', reason: 'Prova de chave inválida'});
          this.destroy(new Error('Autenticação falhou: prova de chave inválida'));
          return;
        }
        this.store.upsertPaired({...paired, lastIp: this.remoteAddress()});
        this.markReady();
        this.sendPlain({t: 'ready', device: this.publicInfo()});
        break;
      }

      case 'auth:failed': {
        this.destroy(new Error(frame.reason || 'Autenticação recusada pelo par'));
        break;
      }

      case 'pair_request': {
        this.handlePairRequest(frame);
        break;
      }

      case 'pair_request_ack': {
        this.handlePairAck(frame);
        break;
      }

      case 'pair:accept': {
        if (!this.remote || this.state !== 'pending-pair') return;
        const expected = c.pairAcceptMac(this.transcript);
        if (!c.safeEqualHex(expected, String(frame.mac || ''))) {
          this.destroy(new Error('Confirmação de pareamento inválida'));
          return;
        }
        this.pairRemoteAccepted = true;
        this.maybeFinishPairing();
        break;
      }

      case 'pair:reply': {
        if (!this.remote) return;
        if (!frame.accepted) {
          this.emit('pairing:rejected', {
            device: this.remoteDevice(),
            reason: frame.reason || 'Recusado pelo outro dispositivo',
          });
          this.destroy(new Error(frame.reason || 'Pareamento recusado'));
          return;
        }
        if (this.role !== 'initiator') return;
        if (!this.pairLocalAccepted) {
          this.destroy(new Error('O outro dispositivo confirmou um código que não foi aceito aqui'));
          return;
        }
        const pairKey = String(frame.pairKey || '');
        if (!/^[0-9a-f]{64}$/.test(pairKey)) {
          this.destroy(new Error('Chave de pareamento inválida recebida'));
          return;
        }
        this.store.upsertPaired({
          id: this.remote.id,
          name: this.remote.name,
          fingerprint: this.remote.fingerprint,
          pairKey,
          lastIp: this.remoteAddress(),
        });
        this.finishPairing();
        break;
      }

      case 'ready': {
        if (!this.isReady) this.markReady();
        break;
      }

      case 'pair:required': {
        this.emit('pairing:required', {device: this.remoteDevice(), reason: frame.reason});
        this.destroy(new Error(frame.reason || 'Pareamento necessário'));
        break;
      }

      default:
        break;
    }
  }

  afterHello() {
    if (this.mode === 'pair') {
      // O iniciador pede o pareamento e só deriva o código após `pair_request_ack`.
      if (this.role === 'initiator') this.requestPairing();
      return;
    }
    if (this.role !== 'initiator') return;
    const paired = this.store.getPaired(this.remote.id);
    if (!paired) {
      this.destroy(new Error('Dispositivo não pareado. Solicite o pareamento pela rede local.'));
      return;
    }
    this.sendPlain({t: 'auth', proof: c.proofFor(paired.pairKey, this.transcript)});
  }

  /**
   * Iniciador: solicita o pareamento via TCP já conectado e aguarda a
   * confirmação de recebimento (`pair_request_ack`) antes de gerar qualquer código.
   */
  requestPairing() {
    if (this.role !== 'initiator') return;
    this.state = 'requested';
    clearTimeout(this.handshakeTimer);
    this.sendPlain({t: 'pair_request', token: this.pairToken}).catch((error) =>
      this.destroy(error)
    );
  }

  /**
   * Respondedor: confirma o recebimento do pedido e só então deriva o código.
   * O token do QR Code (quando presente e válido) dispensa a confirmação manual.
   */
  handlePairRequest(frame) {
    if (this.role !== 'responder' || !this.remote || this.state !== 'requested') return;
    const token = String(frame.token || '');
    const autoAccept =
      this.pairToken.length > 0 && token.length > 0 && c.safeEqualHex(this.pairToken, token);
    this.sendPlain({t: 'pair_request_ack', autoAccept}).catch((error) => this.destroy(error));
    this.enterPairing({autoAccept});
  }

  /** Iniciador: recebeu o ack da conexão real, agora o código pode ser exibido. */
  handlePairAck(frame) {
    if (this.role !== 'initiator' || this.state !== 'requested') return;
    this.enterPairing({autoAccept: Boolean(frame.autoAccept) && this.pairToken.length > 0});
  }

  /**
   * Deriva o código SAS do transcript ECDH da sessão única e abre a confirmação
   * nos dois aparelhos (mesmo código de 6 dígitos em ambos).
   */
  enterPairing({autoAccept = false} = {}) {
    clearTimeout(this.handshakeTimer);
    this.state = 'pending-pair';
    this.pairCode = c.pairingCode(this.transcript);
    clearTimeout(this.pairTimer);
    this.pairTimer = setTimeout(() => {
      if (!this.isReady) this.destroy(new Error('Tempo esgotado aguardando confirmação do código'));
    }, NET.PAIR_TIMEOUT_MS);
    if (this.pairTimer.unref) this.pairTimer.unref();
    this.emit('pairing:request', {
      device: this.remoteDevice(),
      code: this.pairCode,
      source: this.role === 'initiator' ? 'request' : 'incoming',
    });
    if (autoAccept) {
      this.pairLocalAccepted = true;
      this.sendPlain({t: 'pair:accept', mac: c.pairAcceptMac(this.transcript)}).catch((error) =>
        this.destroy(error)
      );
      this.maybeFinishPairing();
    }
  }

  /** Usuário confirma o código exibido; o pareamento só termina com os dois lados. */
  acceptPairing() {
    if (!this.remote || this.state !== 'pending-pair') {
      throw new Error('Nenhuma solicitação de pareamento pendente');
    }
    if (!this.pairLocalAccepted) {
      this.pairLocalAccepted = true;
      this.sendPlain({t: 'pair:accept', mac: c.pairAcceptMac(this.transcript)}).catch((error) =>
        this.destroy(error)
      );
    }
    this.maybeFinishPairing();
    return this.remoteDevice();
  }

  /** Só quem responde gera a chave de pareamento, e só depois das duas confirmações. */
  maybeFinishPairing() {
    if (!this.pairLocalAccepted || !this.pairRemoteAccepted) return;
    if (this.role !== 'responder' || this.isReady) return;
    const pairKey = c.randomHex(32);
    this.store.upsertPaired({
      id: this.remote.id,
      name: this.remote.name,
      fingerprint: this.remote.fingerprint,
      pairKey,
      lastIp: this.remoteAddress(),
    });
    this.sendPlain({t: 'pair:reply', accepted: true, pairKey, device: this.publicInfo()});
    this.finishPairing();
  }

  finishPairing() {
    if (this.isReady) return;
    clearTimeout(this.pairTimer);
    this.pairTimer = null;
    this.markReady();
    this.emit('paired', {device: this.remoteDevice()});
  }

  rejectPairing(reason = 'Recusado pelo usuário') {
    if (this.state === 'pending-pair') {
      this.sendPlain({t: 'pair:reply', accepted: false, reason}).catch(() => undefined);
    }
    this.destroy(new Error(reason));
  }

  markReady() {
    if (this.isReady) return;
    this.isReady = true;
    this.state = 'ready';
    clearTimeout(this.handshakeTimer);
    this.emit('ready', {device: this.remoteDevice()});
  }

  remoteAddress() {
    try {
      return this.socket.remoteAddress ? String(this.socket.remoteAddress).replace(/^::ffff:/, '') : '';
    } catch {
      return '';
    }
  }

  remoteDevice() {
    const remote = this.remote || {};
    return {
      id: String(remote.id || ''),
      name: String(remote.name || 'Dispositivo'),
      deviceType: remote.deviceType === 'mobile' ? 'mobile' : 'pc',
      kind: remote.kind || 'desktop',
      os: remote.os || '',
      ip: this.remoteAddress(),
      port: Number(remote.port) || 0,
      fingerprint: remote.fingerprint || '',
      pin: this.pairCode || '',
      battery: typeof remote.battery === 'number' ? remote.battery : null,
      charging: Boolean(remote.charging),
      paired: true,
      online: true,
    };
  }

  /* ---------------- control messages ---------------- */

  handleMessage(message) {
    if (!message || typeof message !== 'object') return;

    const actionId = typeof message.id === 'string' ? message.id : '';

    if (message.t === 'ack') {
      const waiter = this.actionWaiters.get(actionId);
      if (!waiter) return;
      this.actionWaiters.delete(actionId);
      clearTimeout(waiter.timer);
      const ack = {
        id: actionId,
        module: String(message.module || ''),
        action: String(message.action || ''),
        ok: message.ok !== false,
        result: message.result ?? null,
        error: message.error ? String(message.error) : '',
      };
      waiter.resolve(ack);
      this.emit('ack', {...ack, device: this.remoteDevice()});
      return;
    }

    if (message.t === 'module:state') {
      this.emit('modules', {modules: message.modules || {}, device: this.remoteDevice()});
      return;
    }

    // Ações executáveis no par: o serviço decide executar/recusar e responde com ACK.
    if (ACTION_TYPES.has(message.t)) {
      this.emit('action', {
        id: actionId || `a-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        type: message.t,
        message,
        device: this.remoteDevice(),
      });
      return;
    }

    switch (message.t) {
      case 'ping':
        void this.send({t: 'pong', id: message.id, ts: message.ts});
        break;

      case 'pong': {
        const waiter = this.pingWaiters.get(String(message.id));
        if (waiter) {
          this.pingWaiters.delete(String(message.id));
          clearTimeout(waiter.timer);
          waiter.resolve(Date.now() - waiter.started);
        }
        break;
      }

      case 'clipboard':
        this.emit('clipboard', {text: String(message.text || ''), id: actionId, device: this.remoteDevice()});
        break;

      case 'url':
        this.emit('url', {url: String(message.url || ''), id: actionId, device: this.remoteDevice()});
        break;

      case 'alarm':
        this.emit('alarm', {
          durationMs: Number(message.durationMs) || 20000,
          id: actionId,
          device: this.remoteDevice(),
        });
        break;

      case 'alarm:stop':
        this.emit('alarm:stop', {device: this.remoteDevice()});
        break;

      case 'media:state':
        this.emit('media:state', {state: message.state || null, device: this.remoteDevice()});
        break;

      case 'notification':
        this.emit('notification', {
          app: String(message.app || ''),
          sender: String(message.sender || ''),
          message: String(message.message || ''),
          notifId: String(message.notifId || message.key || ''),
          package: String(message.package || ''),
          actions: Array.isArray(message.actions)
            ? message.actions
                .filter((action) => action && typeof action.title === 'string')
                .map((action, index) => ({
                  index: Number.isFinite(Number(action.index)) ? Number(action.index) : index,
                  title: String(action.title).slice(0, 60),
                }))
            : [],
          canReply: Boolean(message.canReply),
          device: this.remoteDevice(),
        });
        break;

      case 'call':
        this.emit('call', {
          state: String(message.state || 'idle'),
          number: String(message.number || ''),
          device: this.remoteDevice(),
        });
        break;

      case 'specs:request':
        this.emit('specs:request', {device: this.remoteDevice()});
        break;

      case 'specs':
        this.emit('specs', {specs: message.specs || null, device: this.remoteDevice()});
        break;

      case 'power:info':
        this.emit('power:info', {
          info: {
            mac: String(message.mac || ''),
            address: String(message.address || ''),
            broadcast: String(message.broadcast || ''),
            hostname: String(message.hostname || ''),
            deviceName: String(message.deviceName || ''),
          },
          device: this.remoteDevice(),
        });
        break;

      case 'filedownload':
        this.emit('filedownload', {path: String(message.path || ''), device: this.remoteDevice()});
        break;

      case 'file:offer':
        this.onFileOffer(message);
        break;

      case 'file:accept': {
        const entry = this.outgoing.get(String(message.transferId));
        if (entry && !entry.started) {
          entry.started = true;
          clearTimeout(entry.timer);
          void this.pumpOutgoing(entry);
        }
        break;
      }

      case 'file:reject': {
        const entry = this.outgoing.get(String(message.transferId));
        if (entry) this.failOutgoing(entry, message.reason || 'Recusado pelo destinatário');
        break;
      }

      case 'file:chunk':
        this.onFileChunk(message);
        break;

      case 'file:end':
        this.onFileEnd(message);
        break;

      case 'file:cancel':
        this.onFileCancel(message);
        break;

      default:
        this.emit('log', `Mensagem desconhecida ignorada: ${message.t}`);
        break;
    }
  }

  /**
   * Envia uma ação para o par e aguarda o ACK do módulo remoto.
   * @param {{type:string, module:string, fields?:object, timeoutMs?:number}} params
   * @returns {Promise<{ok:boolean, module:string, result:any, error:string}>}
   */
  sendAction({type, module, fields = {}, timeoutMs = 12000}) {
    if (!this.isReady || !this.key) {
      return Promise.reject(new Error('Sessão ainda não autenticada'));
    }
    const id = `a-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const frame = {t: type, id, module, ...fields};
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.actionWaiters.delete(id);
        reject(new Error('Tempo esgotado aguardando confirmação do módulo remoto'));
      }, timeoutMs);
      if (timer.unref) timer.unref();
      this.actionWaiters.set(id, {resolve, reject, timer});
      this.send(frame).catch((error) => {
        clearTimeout(timer);
        this.actionWaiters.delete(id);
        reject(error);
      });
    });
  }

  /** Responde a uma ação recebida (ACK do módulo que executou). */
  sendAck({id, module, action, ok = true, result = null, error = ''}) {
    if (!this.isReady || !this.key) return Promise.resolve();
    if (!id) return Promise.resolve();
    return this.send({t: 'ack', id, module, action, ok, result, error}).catch(() => undefined);
  }

  /* ---------------- ping ---------------- */

  ping(timeoutMs = 6000) {
    const id = `p-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const started = Date.now();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pingWaiters.delete(id);
        reject(new Error('Tempo esgotado aguardando resposta de ping'));
      }, timeoutMs);
      if (timer.unref) timer.unref();
      this.pingWaiters.set(id, {resolve, reject, started, timer});
      this.send({t: 'ping', id, ts: started}).catch((error) => {
        clearTimeout(timer);
        this.pingWaiters.delete(id);
        reject(error);
      });
    });
  }

  /* ---------------- incoming files ---------------- */

  onFileOffer(message) {
    const transferId = String(message.transferId || '');
    if (!transferId) return;

    if (!this.moduleGate('files')) {
      void this.send({t: 'file:reject', transferId, reason: 'Módulo de arquivos desativado'});
      this.emit('log', 'Oferta de arquivo recusada: módulo de arquivos desativado');
      return;
    }

    const settings = this.store.settings;
    if (settings.autoAcceptFiles === 'never') {
      void this.send({t: 'file:reject', transferId, reason: 'Recebimento automático desativado'});
      return;
    }

    try {
      fs.mkdirSync(this.downloadsDir, {recursive: true});
      const safeName = path.basename(String(message.name || 'arquivo')).replace(/[\u0000-\u001f]/g, '');
      const destination = uniquePath(this.downloadsDir, safeName || 'arquivo');
      const stream = fs.createWriteStream(destination);
      const entry = {
        transferId,
        name: path.basename(destination),
        path: destination,
        size: Number(message.size) || 0,
        received: 0,
        hash: crypto.createHash('sha256'),
        stream,
        device: this.remoteDevice(),
      };
      stream.on('error', (error) => {
        this.incoming.delete(transferId);
        this.emit('log', `Falha ao gravar ${entry.name}: ${error.message}`);
      });
      this.incoming.set(transferId, entry);
      void this.send({t: 'file:accept', transferId});
      this.emit('file:start', {transferId, direction: 'received', name: entry.name, total: entry.size});
    } catch (error) {
      void this.send({t: 'file:reject', transferId, reason: error.message});
      this.emit('log', `Não foi possível preparar o arquivo recebido: ${error.message}`);
    }
  }

  onFileChunk(message) {
    const entry = this.incoming.get(String(message.transferId));
    if (!entry) return;
    const buffer = Buffer.from(String(message.data || ''), 'base64');
    entry.hash.update(buffer);
    entry.received += buffer.length;
    const writable = entry.stream.write(buffer);
    if (!writable && this.socket.isPaused() === false) {
      this.socket.pause();
      entry.stream.once('drain', () => this.socket.resume());
    }
    this.emit('file:progress', {
      transferId: entry.transferId,
      direction: 'received',
      name: entry.name,
      transferred: entry.received,
      total: entry.size,
    });
  }

  onFileEnd(message) {
    const entry = this.incoming.get(String(message.transferId));
    if (!entry) return;
    const expectedHash = String(message.sha256 || '');
    entry.stream.end(() => {
      this.incoming.delete(entry.transferId);
      const digest = entry.hash.digest('hex');
      if (expectedHash && digest !== expectedHash) {
        this.emit('log', `Arquivo ${entry.name} corrompido (hash divergente); removido.`);
        try {
          fs.unlinkSync(entry.path);
        } catch {
          // ignore
        }
        return;
      }
      this.emit('file:received', {
        transferId: entry.transferId,
        name: entry.name,
        path: entry.path,
        size: entry.received,
        device: entry.device,
      });
    });
  }

  onFileCancel(message) {
    const entry = this.incoming.get(String(message.transferId));
    if (!entry) return;
    this.incoming.delete(entry.transferId);
    entry.stream.destroy();
    try {
      fs.unlinkSync(entry.path);
    } catch {
      // ignore
    }
    this.emit('log', `Recebimento de ${entry.name} cancelado pelo remetente.`);
  }

  /* ---------------- outgoing files ---------------- */

  /**
   * Envia um arquivo por stream.
   * @param {{name:string, size:number, filePath?:string, buffer?:Buffer}} file
   */
  sendFile(file) {
    if (!this.isReady) {
      return Promise.reject(new Error('Sessão ainda não autenticada'));
    }
    const transferId = `o-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    return new Promise((resolve, reject) => {
      const entry = {
        transferId,
        name: file.name,
        size: Number(file.size) || 0,
        filePath: file.filePath,
        buffer: file.buffer,
        sent: 0,
        started: false,
        resolve,
        reject,
      };
      entry.timer = setTimeout(() => this.failOutgoing(entry, 'Sem resposta do destinatário'), 30000);
      if (entry.timer.unref) entry.timer.unref();
      this.outgoing.set(transferId, entry);
      this.emit('file:start', {transferId, direction: 'sent', name: entry.name, total: entry.size});
      this.send({
        t: 'file:offer',
        transferId,
        name: entry.name,
        size: entry.size,
      }).catch((error) => this.failOutgoing(entry, error.message));
    });
  }

  async pumpOutgoing(entry) {
    const hash = crypto.createHash('sha256');
    const chunkSize = NET.CHUNK_SIZE;
    let handle = null;
    try {
      if (entry.filePath) {
        handle = await fs.promises.open(entry.filePath, 'r');
        const stat = await handle.stat();
        entry.size = stat.size;
      }
      let offset = 0;
      let seq = 0;
      while (offset < entry.size) {
        const length = Math.min(chunkSize, entry.size - offset);
        let chunk;
        if (handle) {
          const buffer = Buffer.allocUnsafe(length);
          const {bytesRead} = await handle.read(buffer, 0, length, offset);
          chunk = buffer.subarray(0, bytesRead);
        } else {
          chunk = entry.buffer.subarray(offset, offset + length);
        }
        if (!chunk || chunk.length === 0) break;
        hash.update(chunk);
        await this.send({
          t: 'file:chunk',
          transferId: entry.transferId,
          seq: seq++,
          data: chunk.toString('base64'),
        });
        offset += chunk.length;
        entry.sent = offset;
        this.emit('file:progress', {
          transferId: entry.transferId,
          direction: 'sent',
          name: entry.name,
          transferred: offset,
          total: entry.size,
        });
      }
      await this.send({
        t: 'file:end',
        transferId: entry.transferId,
        size: entry.size,
        sha256: hash.digest('hex'),
      });
      this.outgoing.delete(entry.transferId);
      entry.resolve({transferId: entry.transferId, bytes: entry.size});
    } catch (error) {
      this.failOutgoing(entry, error.message);
    } finally {
      if (handle) {
        await handle.close().catch(() => undefined);
      }
    }
  }

  failOutgoing(entry, reason) {
    if (!this.outgoing.has(entry.transferId)) return;
    clearTimeout(entry.timer);
    this.outgoing.delete(entry.transferId);
    this.emit('log', `Envio de ${entry.name} falhou: ${reason}`);
    entry.reject(new Error(reason));
  }

  destroy(error) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.handshakeTimer);
    clearTimeout(this.pairTimer);
    this.pairTimer = null;
    this.incoming.forEach((entry) => {
      try {
        entry.stream.destroy();
      } catch {
        // ignore
      }
    });
    this.incoming.clear();
    this.outgoing.forEach((entry) => {
      clearTimeout(entry.timer);
      entry.reject(error || new Error('Sessão encerrada'));
    });
    this.outgoing.clear();
    this.pingWaiters.forEach((waiter) => {
      clearTimeout(waiter.timer);
      waiter.reject(error || new Error('Sessão encerrada'));
    });
    this.pingWaiters.clear();
    this.actionWaiters.forEach((waiter) => {
      clearTimeout(waiter.timer);
      waiter.reject(error || new Error('Sessão encerrada'));
    });
    this.actionWaiters.clear();
    try {
      this.socket.removeAllListeners('data');
      this.socket.destroy();
    } catch {
      // ignore
    }
    this.emit('close', error ? error.message : undefined);
    this.removeAllListeners();
  }
}

module.exports = {LanSession};
