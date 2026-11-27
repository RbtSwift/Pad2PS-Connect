/**
 * Contrato do protocolo Pad2PS Connect v1 (rede local, sem nuvem).
 *
 * Descoberta: UDP broadcast/multicast na porta 1716 (anúncio JSON a cada 4 s).
 * Transporte: TCP com handshake X25519/ECDH P-256 + AES-256-GCM.
 * Cada mensagem de controle é uma linha JSON terminada em "\n".
 * Arquivos trafegam em blocos base64 (`file:chunk`) com confirmação de integridade.
 */

export const DISCOVERY_PORT = 1716;
export const PROTOCOL_VERSION = 1;
export const APP_ID = 'com.rbtswift.pad2psconnect';
export const SERVICE_NAME = 'Pad2PS Connect';

export const TCP_DEFAULT_PORT = 1716;

export type NativeDeviceKind = 'phone' | 'desktop' | 'laptop' | 'tablet';

/** Dispositivo como o backend nativo (Electron/Capacitor) o reporta. */
export interface BridgeDevice {
  id: string;
  name: string;
  deviceType: 'pc' | 'mobile';
  kind: NativeDeviceKind;
  os: string;
  ip: string;
  port: number;
  fingerprint: string;
  pin: string;
  battery: number | null;
  charging: boolean;
  paired: boolean;
  online?: boolean;
  latencyMs?: number;
}

export interface BridgeSpecs {
  deviceId: string;
  deviceName: string;
  deviceType: 'pc' | 'mobile';
  source: 'local' | 'remote';
  collectedAt: string | null;
  pc?: {
    osAndArch: string | null;
    processor: string | null;
    memoryRam: string | null;
    graphicsGpu: string | null;
    storage: string | null;
    motherboardOrModel: string | null;
    displayResolution: string | null;
  };
  mobile?: {
    manufacturerAndModel: string | null;
    androidVersion: string | null;
    chipsetAndArch: string | null;
    memoryRam: string | null;
    internalStorage: string | null;
    displayResolution: string | null;
    batteryCapacityAndHealth: string | null;
  };
}

export interface BridgeMediaState {
  status: string;
  playing?: boolean;
  title: string;
  artist: string;
  album?: string;
  positionSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  player?: string;
}

export type BridgeEvent =
  | {type: 'device'; device: BridgeDevice}
  | {type: 'device:lost'; id: string}
  | {
      type: 'action:ack';
      module: string;
      action: string;
      ok: boolean;
      result?: unknown;
      error?: string;
      device?: BridgeDevice;
    }
  | {
      type: 'command:result';
      command: string;
      code: number;
      stdout: string;
      stderr: string;
      ok: boolean;
      device?: BridgeDevice;
    }
  | {type: 'media:state'; state: BridgeMediaState | null}
  | {type: 'media:control'; action: string; value?: number; ok: boolean}
  | {type: 'modules:updated'; modules: Record<string, boolean>}
  | {type: 'modules:remote'; modules: Record<string, boolean>}
  | {type: 'module:blocked'; module: string}
  | {
      type: 'automation:triggered';
      ruleId?: string;
      triggerKey: string;
      actionKey: string;
      ok: boolean;
    }
  | {type: 'commands:updated'; commands: unknown[]}
  | {type: 'automations:updated'; rules: unknown[]}
  | {type: 'pairing:incoming'; device: BridgeDevice; code?: string}
  | {type: 'pairing:accepted'; device: BridgeDevice}
  | {type: 'pairing:rejected'; device: BridgeDevice; reason?: string}
  | {type: 'ping'; device: BridgeDevice; latencyMs: number}
  | {
      type: 'file:progress';
      transferId: string;
      direction: 'sent' | 'received';
      name: string;
      transferred: number;
      total: number;
    }
  | {type: 'file:received'; name: string; path: string; size: number}
  | {type: 'clipboard'; text: string; deviceId?: string}
  | {type: 'notification'; app: string; sender: string; message: string}
  | {type: 'call'; state: 'ringing' | 'active' | 'idle'; number: string}
  | {type: 'url'; url: string; deviceId?: string}
  | {type: 'alarm'; device?: BridgeDevice; durationMs?: number}
  | {type: 'specs'; scope: 'local' | 'remote'; specs: BridgeSpecs; deviceId?: string}
  | {type: 'log'; message: string}
  | {type: 'error'; message: string};

export interface BridgeStartResult {
  deviceId: string;
  deviceName: string;
  tcpPort: number;
  addresses: string[];
  sessionPin: string;
}

export interface BridgePairResult {
  ok: boolean;
  device?: BridgeDevice;
  error?: string;
}

export interface BridgeFilePayload {
  name: string;
  path?: string;
  size?: number;
  /** Conteúdo base64 quando não há caminho acessível ao processo nativo. */
  data?: string;
}

/** API exposta por `electron-preload.cjs` e pelo plugin Capacitor `Pad2PSConnect`. */
export interface LanBridge {
  start(opts: {deviceName: string; deviceType: 'pc' | 'mobile'}): Promise<BridgeStartResult>;
  stop(): Promise<void>;
  scan(opts?: {timeoutMs?: number}): Promise<BridgeDevice[]>;
  getState(): Promise<{devices: BridgeDevice[]; sessionPin: string; deviceId: string}>;
  /** Pareia por código verificado (SAS). `ip`/`port`/`pairToken` vêm do QR Code. */
  pair(opts: {
    deviceId: string;
    ip?: string;
    port?: number;
    deviceName?: string;
    pairToken?: string;
  }): Promise<BridgePairResult>;
  acceptPairing(opts: {deviceId: string}): Promise<BridgePairResult>;
  localEndpoint?(): Promise<{
    ip: string;
    port: number;
    deviceId: string;
    deviceName: string;
    pairToken?: string;
  }>;
  /** Leitor nativo de QR Code (Android/CameraX); ausente no Desktop. */
  scanQrCode?(): Promise<{text: string}>;
  /** Grava .txt/.pdf em Downloads/Pad2PS-Connect. */
  saveReport?(opts: {name: string; mimeType: string; dataBase64: string}): Promise<{
    ok?: boolean;
    path?: string;
  }>;
  requestMediaPermissions?(): Promise<void>;
  requestSmsPermissions?(): Promise<void>;
  requestPhonePermissions?(): Promise<void>;
  requestLocationPermissions?(): Promise<void>;
  notificationAccess?(): Promise<{granted: boolean}>;
  openNotificationSettings?(): Promise<void>;
  allFilesAccess?(): Promise<{granted: boolean}>;
  openAllFilesAccessSettings?(): Promise<void>;
  wifiSsid?(): Promise<{ssid: string}>;
  rejectPairing(opts: {deviceId: string}): Promise<void>;
  unpair(opts: {deviceId: string}): Promise<void>;
  ping(opts: {deviceId: string}): Promise<{latencyMs: number}>;
  ring(opts: {deviceId: string; durationMs?: number}): Promise<void>;
  stopRing(): Promise<void>;
  sendFiles(opts: {deviceId: string; files: BridgeFilePayload[]}): Promise<{transferIds: string[]}>;
  sendText(opts: {
    deviceId: string;
    kind: 'clipboard' | 'url' | 'input' | 'command' | 'media' | 'shortcut' | 'slide' | 'sms' | 'filedownload';
    text?: string;
    value?: number;
  }): Promise<{ok: boolean; module?: string; result?: unknown; error?: string}>;
  /** Estado autoritativo dos módulos no backend (Desktop/Android). */
  getModules?(): Promise<Record<string, boolean> | {modules: Record<string, boolean>}>;
  setModules?(opts: {modules: Record<string, boolean>}): Promise<Record<string, boolean>>;
  getAutomations?(): Promise<unknown[]>;
  setAutomations?(opts: {rules: unknown[]}): Promise<unknown[]>;
  getCommands?(): Promise<unknown[]>;
  setCommands?(opts: {commands: unknown[]}): Promise<unknown[]>;
  mediaState?(): Promise<BridgeMediaState>;
  getLocalSpecs(): Promise<BridgeSpecs>;
  requestRemoteSpecs(opts: {deviceId: string}): Promise<BridgeSpecs | null>;
  startClipboardSync(opts: {enabled: boolean}): Promise<void>;
  writeClipboard(opts: {text: string}): Promise<void>;
  openDownloads?(): Promise<unknown>;
  onEvent(cb: (event: BridgeEvent) => void): () => void;
  /** Electron: caminho absoluto de um File escolhido no <input type=file>. */
  getFilePath?(file: File): string | null;
}
