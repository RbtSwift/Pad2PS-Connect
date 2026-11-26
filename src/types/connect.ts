/**
 * Tipos centrais e estados iniciais (Zero-Data) do Pad2PS Connect.
 * Estruturado para integração direta com IPC Electron (Desktop) e Capacitor (Android).
 */

export type MobileTab = 'home' | 'control' | 'files' | 'more';

export type DeviceState = 'connected' | 'available' | 'offline';

export type DeviceKind = 'phone' | 'desktop' | 'laptop' | 'tablet';

/** Representa um dispositivo descoberto ou pareado na rede Wi-Fi / LAN local. */
export interface Device {
  id: string;
  name: string;
  os: string;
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

/** Identidade dinâmica da máquina/dispositivo hospedeiro local. */
export interface HostMachineInfo {
  hostname: string;
  platformLabel: string;
  networkLabel: string;
  localIpLabel: string;
  online: boolean;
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
  | 'automations';

export interface PluginMeta {
  id: PluginId;
  name: string;
  description: string;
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

/** Regra de automação por contexto no formato Quando [gatilho] -> Então [ação]. */
export interface AutomationRule {
  id: string;
  triggerKey: string;
  triggerLabel: string;
  actionKey: string;
  actionLabel: string;
  enabled: boolean;
  lastTriggered?: string;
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

export const PLUGIN_DEFINITIONS: PluginMeta[] = [
  {
    id: 'fileTransfer',
    name: 'Compartilhamento de Arquivos e Links',
    description: 'Envio direto de arquivos via LAN e abertura instantânea de URLs no navegador.',
    category: 'transferencia',
  },
  {
    id: 'clipboard',
    name: 'Área de Transferência Compartilhada',
    description: 'Sincronização bidirecional automática de textos e links copiados.',
    category: 'transferencia',
  },
  {
    id: 'touchpad',
    name: 'Entrada Remota (Touchpad, Teclado e Gamepad)',
    description: 'Controle o cursor, cliques, digitação e gamepad virtual pela rede local.',
    category: 'controle',
  },
  {
    id: 'mediaControl',
    name: 'Controle Multimídia (MPRIS)',
    description: 'Reprodução, troca de faixas, barra de progresso e volume do sistema.',
    category: 'controle',
  },
  {
    id: 'notifications',
    name: 'Notificações e Chamadas',
    description: 'Espelhamento de alertas com resposta rápida e monitoramento de ligações.',
    category: 'sistema',
  },
  {
    id: 'sms',
    name: 'Central de SMS & Mensagens Rápidas',
    description: 'Visualize conversas SMS do celular e responda direto pelo teclado do PC.',
    category: 'sistema',
  },
  {
    id: 'remoteCommands',
    name: 'Comandos Remotos',
    description: 'Botões personalizáveis para executar ações e scripts no computador.',
    category: 'sistema',
  },
  {
    id: 'presentation',
    name: 'Controle de Apresentação (Slides)',
    description: 'Avance ou volte slides e utilize o ponteiro laser em tela cheia.',
    category: 'controle',
  },
  {
    id: 'fileBrowser',
    name: 'Navegação Remota (SFTP)',
    description: 'Explore pastas do armazenamento interno do dispositivo pareado e baixe arquivos.',
    category: 'transferencia',
  },
  {
    id: 'automations',
    name: 'Automações por Contexto',
    description: 'Regras locais automáticas baseadas em bateria, chamadas e rede Wi-Fi.',
    category: 'automacoes',
  },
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
};

export const AUTOMATION_TRIGGER_OPTIONS = [
  {key: 'call_received', label: 'receber uma chamada no celular'},
  {key: 'battery_below_15', label: 'a bateria do celular cair abaixo de 15%'},
  {key: 'wifi_connected', label: 'conectar na rede Wi-Fi local'},
  {key: 'file_received', label: 'receber um novo arquivo via LAN'},
  {key: 'device_locked', label: 'bloquear a tela do computador'},
];

export const AUTOMATION_ACTION_OPTIONS = [
  {key: 'pause_media', label: 'Pausar mídia do PC automaticamente'},
  {key: 'desktop_alert', label: 'Exibir alerta discreto no PC'},
  {key: 'sync_clipboard', label: 'Sincronizar área de transferência automaticamente'},
  {key: 'mute_volume', label: 'Silenciar volume do sistema'},
  {key: 'open_launcher', label: 'Abrir Pad2PS-Launcher no PC'},
];

/**
 * Lê informações básicas reais do ambiente sem inventar hardware, IP ou bateria.
 */
export function detectLocalHostInfo(): HostMachineInfo {
  if (typeof navigator === 'undefined') {
    return {
      hostname: 'Este Dispositivo',
      platformLabel: 'Sistema Local',
      networkLabel: 'Aguardando rede...',
      localIpLabel: 'Aguardando rede...',
      online: true,
    };
  }

  const ua = navigator.userAgent.toLowerCase();
  let platformLabel = 'Sistema Local';
  if (ua.includes('android')) {
    platformLabel = 'Android';
  } else if (ua.includes('linux')) {
    platformLabel = 'Linux';
  } else if (ua.includes('windows')) {
    platformLabel = 'Windows';
  } else if (ua.includes('mac')) {
    platformLabel = 'macOS';
  }

  const online = navigator.onLine;
  return {
    hostname: 'Este Dispositivo',
    platformLabel,
    networkLabel: online ? 'Rede local ativa' : 'Sem conexão Wi-Fi / LAN',
    localIpLabel: 'Aguardando rede...',
    online,
  };
}

/** Gera código efêmero de 6 dígitos para pareamento da sessão local. */
export function generateSessionPairingCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  const str = String(num);
  return `${str.slice(0, 3)} ${str.slice(3)}`;
}
