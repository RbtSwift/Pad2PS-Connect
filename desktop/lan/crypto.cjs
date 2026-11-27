'use strict';

/**
 * Criptografia do Pad2PS Connect:
 *  - Identidade persistente: segredo aleatório de 32 bytes (impressão digital SHA-256).
 *  - Handshake: ECDH P-256 efêmero por conexão + HKDF-SHA256 -> chave AES-256-GCM.
 *  - Autenticação mútua: HMAC-SHA256 sobre o transcript com a chave de pareamento.
 */

const crypto = require('crypto');

const HKDF_INFO = Buffer.from('pad2ps-connect-v1');
const SAS_INFO = Buffer.from('pad2ps-connect-sas-v1');
const PAIR_ACCEPT_INFO = Buffer.from('pad2ps-pair-accept');
const GCM_TAG_BYTES = 16;

function randomHex(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function randomPin() {
  const value = crypto.randomInt(100000, 1000000);
  const str = String(value);
  return `${str.slice(0, 3)} ${str.slice(3)}`;
}

function normalizePin(pin) {
  return String(pin || '').replace(/\D+/g, '');
}

function sha256(input) {
  return crypto.createHash('sha256').update(input).digest();
}

function sha256Hex(input) {
  return sha256(input).toString('hex');
}

function fingerprintFromSecret(secretHex) {
  return sha256Hex(Buffer.from(secretHex, 'hex')).slice(0, 40);
}

function createEcdh() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return ecdh;
}

/**
 * Deriva a chave de tráfego a partir do segredo ECDH.
 * O salt usa a ordem canônica iniciador -> respondedor, idêntica nos dois lados.
 */
function deriveTrafficKey(sharedSecret, initiatorPublicKey, responderPublicKey) {
  const salt = sha256(Buffer.concat([initiatorPublicKey, responderPublicKey]));
  const key = crypto.hkdfSync('sha256', sharedSecret, salt, HKDF_INFO, 32);
  return Buffer.from(key);
}

/**
 * Transcript autenticado da sessão (ordem estável: iniciador, depois respondedor).
 */
function sessionTranscript({initiatorPub, responderPub, initiatorId, responderId}) {
  return sha256(
    Buffer.concat([
      initiatorPub,
      responderPub,
      Buffer.from(String(initiatorId), 'utf8'),
      Buffer.from(String(responderId), 'utf8'),
    ])
  );
}

/**
 * Código de verificação de 6 dígitos derivado do transcript da sessão (SAS).
 * Ambos os lados calculam exatamente o mesmo valor após o handshake ECDH,
 * sem que nenhum PIN seja trocado pelo usuário (modelo KDE Connect / Bluetooth).
 */
function pairingCode(transcript) {
  const mac = crypto.createHmac('sha256', transcript).update(SAS_INFO).digest();
  const value = mac.readUInt32BE(0) % 1000000;
  const digits = String(value).padStart(6, '0');
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

/** MAC que confirma a aceitação do código exibido nos dois aparelhos. */
function pairAcceptMac(transcript) {
  return crypto.createHmac('sha256', transcript).update(PAIR_ACCEPT_INFO).digest('hex');
}

function proofFor(pairKeyHex, transcript) {
  return crypto
    .createHmac('sha256', Buffer.from(String(pairKeyHex), 'hex'))
    .update(transcript)
    .digest('hex');
}

function safeEqualHex(a, b) {
  try {
    const bufA = Buffer.from(String(a), 'hex');
    const bufB = Buffer.from(String(b), 'hex');
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/** Cifra um objeto JSON em AES-256-GCM (IV aleatório de 12 bytes por quadro). */
function sealJson(key, value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    enc: 1,
    iv: iv.toString('base64'),
    data: Buffer.concat([ciphertext, tag]).toString('base64'),
  };
}

/** Decifra um quadro AES-256-GCM. Lança em caso de adulteração. */
function openJson(key, frame) {
  const iv = Buffer.from(String(frame.iv || ''), 'base64');
  const payload = Buffer.from(String(frame.data || ''), 'base64');
  if (iv.length !== 12 || payload.length <= GCM_TAG_BYTES) {
    throw new Error('Quadro cifrado inválido');
  }
  const tag = payload.subarray(payload.length - GCM_TAG_BYTES);
  const ciphertext = payload.subarray(0, payload.length - GCM_TAG_BYTES);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(plaintext.toString('utf8'));
}

module.exports = {
  randomHex,
  randomPin,
  normalizePin,
  sha256,
  sha256Hex,
  fingerprintFromSecret,
  createEcdh,
  deriveTrafficKey,
  sessionTranscript,
  pairingCode,
  pairAcceptMac,
  proofFor,
  safeEqualHex,
  sealJson,
  openJson,
};
