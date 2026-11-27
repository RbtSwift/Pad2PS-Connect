/**
 * Tipos centrais, constantes iniciais (Zero-Data) e configurações persistentes do Pad2PS Connect.
 * Estruturado para integração direta com IPC Electron (Desktop) e Capacitor (Android).
 */

export type LocaleCode = 'pt-BR' | 'en-US';

export type MobileTab = 'home' | 'control' | 'files' | 'more';

export type DeviceState = 'connected' | 'available' | 'offline';

export type DeviceType = 'pc' | 'mobile';

export type DeviceKind = 'phone' | 'desktop' | 'laptop' | 'tablet';

export type AutoAcceptFilesMode = 'ask' | 'paired' | 'never';

/** Representa um dispositivo descoberto ou pareado na rede Wi-Fi / LAN local. */
export interface Device {
  id: string;
  name: string;
  os: string;
  deviceType: DeviceType;
  kind: DeviceKind;
  state: DeviceState;
  ip: string;
  battery: number | null;
  charging: boolean;
  latencyMs?: number;
  lastSeen?: string;
  pairingCode: string;
  fingerprint: string;
}

/** Alias de compatibilidade para componentes de lista de rede. */
export type NetworkDevice = Device;

export type HostPlatformKey = 'android' | 'linux' | 'windows' | 'macos' | 'local';

/** Identidade dinâmica da máquina/dispositivo hospedeiro local. */
export interface HostMachineInfo {
  customName: string;
  platformKey: HostPlatformKey;
  deviceType: DeviceType;
  online: boolean;
}

/** Configurações Gerais persistidas em localStorage. */
export interface GeneralSettings {
  deviceName: string;
  soundNotifications: boolean;
  autoAcceptFiles: AutoAcceptFilesMode;
}

export type PluginId =
  | 'fileTransfer'
  | 'clipboard'
  | 'touchpad'
  | 'mediaControl'
  | 'notifications'
  | 'sms'
  | 'remoteCommands'
  | 'presentation'
  | 'fileBrowser'
  | 'automations'
  | 'deviceSpecs'
  | 'taskManager'
  | 'powerSession'
  | 'deviceFinder'
  | 'appAudioMixer'
  | 'richNotifications'
  | 'remoteFileBrowser'
  | 'wirelessAudioSink'
  | 'remoteCameraMic'
  | 'screenMirror';

export interface PluginDefinition {
  id: PluginId;
  category: 'transferencia' | 'controle' | 'sistema' | 'automacoes';
}

export type TransferFileType = 'apk' | 'png' | 'mp4' | 'zip' | 'pdf' | 'url';

/** Representa uma transferência de arquivo ou link URL via rede local. */
export interface FileTransfer {
  id: string;
  name: string;
  fileType: TransferFileType;
  sizeLabel: string;
  direction: 'sent' | 'received';
  status: 'sending' | 'completed';
  progress: number;
  timestamp: string;
  targetPath?: string;
}

export type TransferItem = FileTransfer;

/** Notificação espelhada do dispositivo remoto. */
export interface NotificationItem {
  id: string;
  app: string;
  sender: string;
  message: string;
  time: string;
  repliedText?: string;
  /** Chave da notificação no Android (permite executar ações remotas). */
  notifId?: string;
  packageName?: string;
  /** Ações rápidas publicadas pelo aplicativo de origem. */
  actions?: NotificationAction[];
  canReply?: boolean;
  deviceId?: string;
}

/** Ação rápida de uma notificação (Responder, Marcar como lida, Dispensar…). */
export interface NotificationAction {
  index: number;
  title: string;
}

/** Processo ativo no computador conectado (Gerenciador de Tarefas). */
export interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
}

export interface ProcessSnapshot {
  platform: string;
  processes: ProcessInfo[];
  total: number;
}

/** MAC/IP/broadcast usados no Wake-on-LAN e no controle de sessão. */
export interface PowerInfo {
  ok: boolean;
  mac: string;
  address: string;
  broadcast: string;
  hostname: string;
  interface?: string;
  platform?: string;
  deviceName?: string;
}

/** Fluxo de áudio de um aplicativo (PipeWire/PulseAudio). */
export interface AudioStreamInfo {
  index: number;
  app: string;
  media: string;
  volume: number;
  muted: boolean;
  sink?: string;
}

export interface SmsMessage {
  id: string;
  sender: 'me' | 'contact';
  text: string;
  time: string;
}

export interface SmsConversation {
  id: string;
  contactName: string;
  phone: string;
  unread?: boolean;
  messages: SmsMessage[];
}

export type AutomationTriggerKey =
  | 'call_received'
  | 'battery_below_15'
  | 'wifi_connected'
  | 'file_received'
  | 'device_locked';

export type AutomationActionKey =
  | 'pause_media'
  | 'desktop_alert'
  | 'sync_clipboard'
  | 'mute_volume'
  | 'open_launcher';

/** Regra de automação por contexto no formato Quando [gatilho] -> Então [ação]. */
export interface AutomationRule {
  id: string;
  triggerKey: AutomationTriggerKey | string;
  triggerLabel?: string;
  actionKey: AutomationActionKey | string;
  actionLabel?: string;
  enabled: boolean;
  lastTriggeredKey?: 'newly_created' | 'tested_now';
}

/** Atalho de comando remoto executável no host conectado. */
export interface RemoteCommand {
  id: string;
  name: string;
  command: string;
  iconKey: 'launcher' | 'lock' | 'suspend' | 'power' | 'screenshot' | 'terminal';
  danger?: boolean;
}

/** Estado atual da reprodução multimídia via MPRIS2. */
export interface MediaTrackState {
  title: string;
  artist: string;
  source: string;
  durationSec: number;
  positionSec: number;
  isPlaying: boolean;
  volume: number;
  muted: boolean;
}

/** Entrada de diretório ou arquivo remoto montado via SFTP. */
export interface RemoteFsEntry {
  id: string;
  name: string;
  type: 'folder' | 'file';
  sizeLabel?: string;
  modifiedAt: string;
  extension?: 'apk' | 'png' | 'mp4' | 'zip' | 'pdf';
  children?: RemoteFsEntry[];
}

export interface ToastMessage {
  id: string;
  title: string;
  detail?: string;
  tone?: 'accent' | 'success' | 'warning' | 'danger';
}

export interface NetworkLogEntry {
  id: string;
  timestamp: string;
  message: string;
}

export interface PcHardwareSpecs {
  osAndArch: string | null;
  processor: string | null;
  memoryRam: string | null;
  graphicsGpu: string | null;
  storage: string | null;
  motherboardOrModel: string | null;
  displayResolution: string | null;
}

export interface MobileHardwareSpecs {
  manufacturerAndModel: string | null;
  androidVersion: string | null;
  chipsetAndArch: string | null;
  memoryRam: string | null;
  internalStorage: string | null;
  displayResolution: string | null;
  batteryCapacityAndHealth: string | null;
}

export interface DeviceSpecs {
  deviceId: string;
  deviceName: string;
  deviceType: DeviceType;
  source: 'local' | 'remote';
  collectedAt: string | null;
  pc?: PcHardwareSpecs;
  mobile?: MobileHardwareSpecs;
}

/* ============================================================================
 * Estados Iniciais Vazios (Zero-Data / Produção)
 * ============================================================================ */

export const INITIAL_DEVICES: Device[] = [];
export const INITIAL_TRANSFERS: FileTransfer[] = [];
export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];
export const INITIAL_SMS_CONVERSATIONS: SmsConversation[] = [];
export const INITIAL_AUTOMATION_RULES: AutomationRule[] = [];
export const INITIAL_COMMANDS: RemoteCommand[] = [];
export const INITIAL_REMOTE_FILES: RemoteFsEntry[] = [];
export const INITIAL_CLIPBOARD_TEXT = '';

export const INITIAL_MEDIA_STATE: MediaTrackState = {
  title: '',
  artist: '',
  source: '',
  durationSec: 0,
  positionSec: 0,
  isPlaying: false,
  volume: 75,
  muted: false,
};

export const INITIAL_GENERAL_SETTINGS: GeneralSettings = {
  deviceName: '',
  soundNotifications: true,
  autoAcceptFiles: 'ask',
};

export const PLUGIN_DEFINITIONS: PluginDefinition[] = [
  {id: 'fileTransfer', category: 'transferencia'},
  {id: 'clipboard', category: 'transferencia'},
  {id: 'touchpad', category: 'controle'},
  {id: 'mediaControl', category: 'controle'},
  {id: 'notifications', category: 'sistema'},
  {id: 'sms', category: 'sistema'},
  {id: 'remoteCommands', category: 'sistema'},
  {id: 'presentation', category: 'controle'},
  {id: 'fileBrowser', category: 'transferencia'},
  {id: 'automations', category: 'automacoes'},
  {id: 'deviceSpecs', category: 'sistema'},
  {id: 'taskManager', category: 'sistema'},
  {id: 'powerSession', category: 'sistema'},
  {id: 'deviceFinder', category: 'controle'},
  {id: 'appAudioMixer', category: 'controle'},
  {id: 'richNotifications', category: 'sistema'},
  {id: 'remoteFileBrowser', category: 'transferencia'},
  {id: 'wirelessAudioSink', category: 'controle'},
  {id: 'remoteCameraMic', category: 'controle'},
  {id: 'screenMirror', category: 'controle'},
];

export const DEFAULT_ENABLED_PLUGINS: Record<PluginId, boolean> = {
  fileTransfer: true,
  clipboard: true,
  touchpad: true,
  mediaControl: true,
  notifications: true,
  sms: true,
  remoteCommands: true,
  presentation: true,
  fileBrowser: true,
  automations: true,
  deviceSpecs: true,
  taskManager: true,
  powerSession: true,
  deviceFinder: true,
  appAudioMixer: true,
  richNotifications: true,
  // Streaming nasce desligado: só liga quando o usuário ativar no gerenciador.
  remoteFileBrowser: true,
  wirelessAudioSink: false,
  remoteCameraMic: false,
  screenMirror: false,
};

export const AUTOMATION_TRIGGER_KEYS: AutomationTriggerKey[] = [
  'call_received',
  'battery_below_15',
  'wifi_connected',
  'file_received',
  'device_locked',
];

export const AUTOMATION_ACTION_KEYS: AutomationActionKey[] = [
  'pause_media',
  'desktop_alert',
  'sync_clipboard',
  'mute_volume',
  'open_launcher',
];

/**
 * Lê informações básicas reais do ambiente sem inventar hardware, IP ou bateria.
 */
export function detectLocalHostInfo(customName = ''): HostMachineInfo {
  if (typeof navigator === 'undefined') {
    return {
      customName,
      platformKey: 'local',
      deviceType: 'pc',
      online: true,
    };
  }

  const ua = navigator.userAgent.toLowerCase();
  let platformKey: HostPlatformKey = 'local';
  let deviceType: DeviceType = 'pc';

  if (ua.includes('android') || ua.includes('iphone') || ua.includes('ipad') || ua.includes('mobile')) {
    platformKey = ua.includes('android') ? 'android' : 'local';
    deviceType = 'mobile';
  } else if (ua.includes('linux')) {
    platformKey = 'linux';
  } else if (ua.includes('windows')) {
    platformKey = 'windows';
  } else if (ua.includes('mac')) {
    platformKey = 'macos';
  }

  return {
    customName: customName.trim(),
    platformKey,
    deviceType,
    online: navigator.onLine,
  };
}

/** Gera código efêmero de 6 dígitos para pareamento da sessão local. */
export function generateSessionPairingCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  const str = String(num);
  return `${str.slice(0, 3)} ${str.slice(3)}`;
}
