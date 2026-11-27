'use strict';

/**
 * Constantes compartilhadas do protocolo Pad2PS Connect v1.
 * O mesmo contrato é implementado em Node (desktop/lan) e em Java (android plugin).
 */

const NET = {
  APP_ID: 'com.rbtswift.pad2psconnect',
  APP_TAG: 'Pad2PS-Connect',
  PROTOCOL_VERSION: 1,
  DISCOVERY_PORT: 1716,
  MULTICAST_ADDRESS: '239.255.42.99',
  /** Porta TCP do pareamento/sessão (UDP de descoberta usa a mesma 1716). */
  DEFAULT_TCP_PORT: 1716,
  ANNOUNCE_INTERVAL_MS: 4000,
  DEVICE_TTL_MS: 12000,
  CHUNK_SIZE: 32 * 1024,
  HANDSHAKE_TIMEOUT_MS: 12000,
  /** Tempo para os dois usuários confirmarem o mesmo código SAS. */
  PAIR_TIMEOUT_MS: 120000,
};

module.exports = {NET};
