'use strict';

/**
 * Descoberta automática na rede local via UDP broadcast/multicast na porta 1716.
 * Anuncia identidade a cada 4 s e mantém um roster com expiração por TTL.
 */

const dgram = require('dgram');
const os = require('os');
const {EventEmitter} = require('events');
const {NET} = require('./protocol.cjs');

function broadcastAddresses() {
  const addresses = new Set(['255.255.255.255', NET.MULTICAST_ADDRESS]);
  const interfaces = os.networkInterfaces();
  Object.values(interfaces).forEach((entries) => {
    (entries || []).forEach((entry) => {
      if (!entry || entry.family !== 'IPv4' || entry.internal) return;
      const ipParts = entry.address.split('.').map(Number);
      const maskParts = (entry.netmask || '255.255.255.0').split('.').map(Number);
      if (ipParts.length !== 4 || maskParts.length !== 4) return;
      const broadcast = ipParts.map((octet, index) => (octet & maskParts[index]) | (~maskParts[index] & 255));
      addresses.add(broadcast.join('.'));
    });
  });
  return [...addresses];
}

class LanDiscovery extends EventEmitter {
  /**
   * @param {{identity:() => object, tcpPort:() => number, sessionPin:() => string,
   *          log?: (message: string) => void}} options
   */
  constructor(options) {
    super();
    this.options = options;
    this.socket = null;
    this.announceTimer = null;
    this.sweepTimer = null;
    this.roster = new Map();
    this.scanning = false;
  }

  start() {
    if (this.socket) return;
    const socket = dgram.createSocket({type: 'udp4', reuseAddr: true});
    this.socket = socket;

    socket.on('error', (error) => {
      this.options.log?.(`UDP 1716: ${error.message}`);
    });

    socket.on('message', (buffer, rinfo) => this.onPacket(buffer, rinfo));

    socket.bind(NET.DISCOVERY_PORT, () => {
      try {
        socket.setBroadcast(true);
        socket.setMulticastTTL(16);
      } catch (error) {
        this.options.log?.(`Broadcast UDP indisponível: ${error.message}`);
      }
      try {
        socket.addMembership(NET.MULTICAST_ADDRESS);
      } catch {
        // Multicast é opcional; broadcast já cobre a maioria das redes.
      }
      this.options.log?.(
        `Descoberta UDP ativa na porta ${NET.DISCOVERY_PORT} (broadcast + multicast ${NET.MULTICAST_ADDRESS})`
      );
      this.announce();
      this.announceTimer = setInterval(() => this.announce(), NET.ANNOUNCE_INTERVAL_MS);
      this.sweepTimer = setInterval(() => this.sweep(), 1000);
    });
  }

  stop() {
    clearInterval(this.announceTimer);
    clearInterval(this.sweepTimer);
    this.announceTimer = null;
    this.sweepTimer = null;
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      try {
        socket.close();
      } catch {
        // ignore
      }
    }
    this.roster.clear();
  }

  payload() {
    const identity = this.options.identity();
    return {
      app: NET.APP_TAG,
      v: NET.PROTOCOL_VERSION,
      t: 'announce',
      id: identity.id,
      name: identity.name,
      deviceType: identity.deviceType,
      kind: identity.kind,
      os: identity.os,
      fingerprint: identity.fingerprint,
      port: this.options.tcpPort(),
      sessionPin: this.options.sessionPin(),
      battery: identity.battery ?? null,
      charging: Boolean(identity.charging),
      ts: Date.now(),
    };
  }

  announce() {
    const socket = this.socket;
    if (!socket) return;
    const packet = Buffer.from(JSON.stringify(this.payload()), 'utf8');
    broadcastAddresses().forEach((address) => {
      try {
        socket.send(packet, 0, packet.length, NET.DISCOVERY_PORT, address, () => undefined);
      } catch {
        // Interface sem broadcast; segue para a próxima.
      }
    });
  }

  onPacket(buffer, rinfo) {
    let message;
    try {
      message = JSON.parse(buffer.toString('utf8'));
    } catch {
      return;
    }
    if (!message || message.app !== NET.APP_TAG) return;
    if (Number(message.v) !== NET.PROTOCOL_VERSION) return;

    const identity = this.options.identity();
    if (message.id === identity.id) return;

    if (message.t === 'discover') {
      const socket = this.socket;
      if (!socket) return;
      const packet = Buffer.from(JSON.stringify(this.payload()), 'utf8');
      try {
        socket.send(packet, 0, packet.length, rinfo.port, rinfo.address, () => undefined);
      } catch {
        // ignore
      }
      return;
    }

    if (message.t !== 'announce') return;

    const device = {
      id: String(message.id),
      name: String(message.name || 'Dispositivo'),
      deviceType: message.deviceType === 'mobile' ? 'mobile' : 'pc',
      kind: typeof message.kind === 'string' ? message.kind : 'desktop',
      os: String(message.os || ''),
      ip: String(rinfo.address || '').replace(/^::ffff:/, ''),
      port: Number(message.port) || 0,
      fingerprint: String(message.fingerprint || ''),
      pin: String(message.sessionPin || ''),
      battery: typeof message.battery === 'number' ? message.battery : null,
      charging: Boolean(message.charging),
      online: true,
      paired: false,
    };

    const previous = this.roster.get(device.id);
    device.paired = previous ? previous.paired : false;
    device.latencyMs = previous ? previous.latencyMs : undefined;
    device.lastSeenAt = Date.now();
    this.roster.set(device.id, device);
    this.emit('device', device);
  }

  sweep() {
    const now = Date.now();
    this.roster.forEach((device, id) => {
      if (now - (device.lastSeenAt || 0) > NET.DEVICE_TTL_MS) {
        this.roster.delete(id);
        this.emit('device:lost', id);
      }
    });
  }

  markPaired(id, paired) {
    const device = this.roster.get(id);
    if (device) device.paired = Boolean(paired);
  }

  list() {
    return [...this.roster.values()].map((device) => ({
      id: device.id,
      name: device.name,
      deviceType: device.deviceType,
      kind: device.kind,
      os: device.os,
      ip: device.ip,
      port: device.port,
      fingerprint: device.fingerprint,
      pin: device.pin,
      battery: device.battery,
      charging: device.charging,
      online: true,
      paired: Boolean(device.paired),
      latencyMs: device.latencyMs,
    }));
  }

  get(id) {
    return this.roster.get(id) || null;
  }

  /** Envia um pedido de anúncio imediato e coleta respostas por `timeoutMs`. */
  scan(timeoutMs = 3000) {
    const socket = this.socket;
    if (socket) {
      const packet = Buffer.from(JSON.stringify({...this.payload(), t: 'discover'}), 'utf8');
      broadcastAddresses().forEach((address) => {
        try {
          socket.send(packet, 0, packet.length, NET.DISCOVERY_PORT, address, () => undefined);
        } catch {
          // ignore
        }
      });
      this.announce();
    }
    return new Promise((resolve) => {
      setTimeout(() => resolve(this.list()), timeoutMs);
    });
  }
}

module.exports = {LanDiscovery};
