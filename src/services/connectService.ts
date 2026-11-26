/**
 * Camada única de integração e persistência do Pad2PS Connect.
 * Mantém os componentes visuais desacoplados para futura conexão com Electron IPC / Capacitor LAN.
 */

import {
  DEFAULT_ENABLED_PLUGINS,
  INITIAL_AUTOMATION_RULES,
  INITIAL_COMMANDS,
  INITIAL_GENERAL_SETTINGS,
  type AutomationRule,
  type Device,
  type DeviceSpecs,
  type GeneralSettings,
  type HostMachineInfo,
  type NetworkLogEntry,
  type PluginId,
  type RemoteCommand,
  type RemoteFsEntry,
  type TransferFileType,
} from '../types/connect';
import type {PairingModalMode} from '../components/PairingModal';

const STORAGE_KEYS = {
  generalSettings: 'pad2ps_connect_general_settings',
  automations: 'pad2ps_connect_automations',
  commands: 'pad2ps_connect_commands',
  enabledPlugins: 'pad2ps_connect_plugins',
  themeId: 'pad2ps_connect_theme',
  onboardingDone: 'pad2ps_connect_onboarding_done',
} as const;

export type ConnectServiceEvent =
  | {type: 'scan:started'}
  | {type: 'scan:completed'; devices: Device[]}
  | {type: 'pairing:requested'; device: Device; mode: PairingModalMode}
  | {type: 'pairing:accepted'; device: Device}
  | {type: 'pairing:rejected'; device: Device}
  | {type: 'device:unpaired'; device: Device}
  | {type: 'ping:sent'; device: Device}
  | {type: 'alarm:started'; device: Device}
  | {type: 'alarm:stopped'}
  | {
      type: 'files:sent';
      target: Device | null;
      files: Array<{name: string; sizeLabel: string; fileType: TransferFileType}>;
    }
  | {type: 'url:sent'; target: Device | null; url: string}
  | {type: 'clipboard:synced'; target: Device | null; text: string}
  | {type: 'remote:action'; target: Device | null; actionLabel: string}
  | {type: 'remote:text'; target: Device | null; text: string}
  | {type: 'remote:command'; target: Device | null; command: RemoteCommand}
  | {type: 'media:control'; target: Device | null; action: 'play' | 'pause' | 'prev' | 'next' | 'seek' | 'volume' | 'mute'; value?: number}
  | {type: 'sms:sent'; target: Device | null; conversationId: string; text: string}
  | {type: 'sms:new'; target: Device | null; recipient: string; text: string}
  | {type: 'presentation:slide'; target: Device | null; slideNumber: number}
  | {type: 'sftp:download'; target: Device | null; entry: RemoteFsEntry; fullPath: string}
  | {type: 'specs:local_requested'; specs: DeviceSpecs}
  | {type: 'specs:remote_requested'; target: Device | null; specs: DeviceSpecs | null}
  | {type: 'log:added'; entry: NetworkLogEntry}
  | {type: 'logs:cleared'};

export type ConnectServiceListener = (event: ConnectServiceEvent) => void;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

class ConnectService {
  private listeners = new Set<ConnectServiceListener>();
  private scanTimer: number | null = null;
  private logs: NetworkLogEntry[] = [];

  subscribe(listener: ConnectServiceListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: ConnectServiceEvent): void {
    this.listeners.forEach((listener) => listener(event));
  }

  /* ---- LocalStorage Persistence ---- */

  loadGeneralSettings(): GeneralSettings {
    const saved = safeReadJson<Partial<GeneralSettings>>(STORAGE_KEYS.generalSettings, {});
    return {
      deviceName: typeof saved.deviceName === 'string' ? saved.deviceName : INITIAL_GENERAL_SETTINGS.deviceName,
      soundNotifications:
        typeof saved.soundNotifications === 'boolean'
          ? saved.soundNotifications
          : INITIAL_GENERAL_SETTINGS.soundNotifications,
      autoAcceptFiles:
        saved.autoAcceptFiles === 'ask' ||
        saved.autoAcceptFiles === 'paired' ||
        saved.autoAcceptFiles === 'never'
          ? saved.autoAcceptFiles
          : INITIAL_GENERAL_SETTINGS.autoAcceptFiles,
    };
  }

  saveGeneralSettings(settings: GeneralSettings): void {
    safeWriteJson(STORAGE_KEYS.generalSettings, settings);
  }

  loadAutomations(): AutomationRule[] {
    const saved = safeReadJson<AutomationRule[]>(STORAGE_KEYS.automations, INITIAL_AUTOMATION_RULES);
    return Array.isArray(saved) ? saved : INITIAL_AUTOMATION_RULES;
  }

  saveAutomations(rules: AutomationRule[]): void {
    safeWriteJson(STORAGE_KEYS.automations, rules);
  }

  loadRemoteCommands(): RemoteCommand[] {
    const saved = safeReadJson<RemoteCommand[]>(STORAGE_KEYS.commands, INITIAL_COMMANDS);
    return Array.isArray(saved) ? saved : INITIAL_COMMANDS;
  }

  saveRemoteCommands(commands: RemoteCommand[]): void {
    safeWriteJson(STORAGE_KEYS.commands, commands);
  }

  loadEnabledPlugins(): Record<PluginId, boolean> {
    const saved = safeReadJson<Partial<Record<PluginId, boolean>>>(
      STORAGE_KEYS.enabledPlugins,
      {}
    );
    return {...DEFAULT_ENABLED_PLUGINS, ...saved};
  }

  saveEnabledPlugins(plugins: Record<PluginId, boolean>): void {
    safeWriteJson(STORAGE_KEYS.enabledPlugins, plugins);
  }

  loadThemeId(defaultThemeId: string): string {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.themeId) ?? defaultThemeId;
    } catch {
      return defaultThemeId;
    }
  }

  saveThemeId(themeId: string): void {
    try {
      window.localStorage.setItem(STORAGE_KEYS.themeId, themeId);
    } catch {
      // Ignore storage access errors
    }
  }

  hasCompletedOnboarding(): boolean {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.onboardingDone) === 'true';
    } catch {
      return true;
    }
  }

  markOnboardingCompleted(): void {
    try {
      window.localStorage.setItem(STORAGE_KEYS.onboardingDone, 'true');
    } catch {
      // Ignore storage access errors
    }
  }

  /* ---- Diagnostic Network Logs (Zero-Data initial state) ---- */

  addLog(message: string): NetworkLogEntry {
    const trimmed = message.trim();
    const now = new Date();
    const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

    const entry: NetworkLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      message: trimmed,
    };

    this.logs = [entry, ...this.logs].slice(0, 200);
    this.emit({type: 'log:added', entry});
    return entry;
  }

  getLogs(): NetworkLogEntry[] {
    return [...this.logs];
  }

  clearLogs(): void {
    this.logs = [];
    this.emit({type: 'logs:cleared'});
  }

  /* ---- Local Network Actions (Ready for Electron IPC / Capacitor Bridge) ---- */

  scanNetwork(knownDevices: Device[], onDone: (discovered: Device[]) => void): void {
    this.emit({type: 'scan:started'});
    if (this.scanTimer !== null) {
      window.clearTimeout(this.scanTimer);
    }
    this.scanTimer = window.setTimeout(() => {
      this.scanTimer = null;
      this.emit({type: 'scan:completed', devices: knownDevices});
      onDone(knownDevices);
    }, 1100);
  }

  requestPairing(device: Device, mode: PairingModalMode): void {
    this.emit({type: 'pairing:requested', device, mode});
  }

  acceptPairing(device: Device): Device {
    const connected: Device = {...device, state: 'connected'};
    this.emit({type: 'pairing:accepted', device: connected});
    return connected;
  }

  rejectPairing(device: Device): void {
    this.emit({type: 'pairing:rejected', device});
  }

  unpairDevice(device: Device): Device {
    const available: Device = {...device, state: 'available'};
    this.emit({type: 'device:unpaired', device: available});
    return available;
  }

  sendPing(device: Device): void {
    this.emit({type: 'ping:sent', device});
  }

  ringDevice(device: Device): void {
    this.emit({type: 'alarm:started', device});
  }

  stopRinging(): void {
    this.emit({type: 'alarm:stopped'});
  }

  sendFiles(
    target: Device | null,
    files: Array<{name: string; sizeLabel: string; fileType: TransferFileType}>
  ): void {
    this.emit({type: 'files:sent', target, files});
  }

  sendUrl(target: Device | null, url: string): void {
    this.emit({type: 'url:sent', target, url});
  }

  syncClipboard(target: Device | null, text: string): void {
    this.emit({type: 'clipboard:synced', target, text});
  }

  sendTouchpadAction(target: Device | null, actionLabel: string): void {
    this.emit({type: 'remote:action', target, actionLabel});
  }

  sendRemoteText(target: Device | null, text: string): void {
    this.emit({type: 'remote:text', target, text});
  }

  executeRemoteCommand(target: Device | null, command: RemoteCommand): void {
    this.emit({type: 'remote:command', target, command});
  }

  controlMedia(
    target: Device | null,
    action: 'play' | 'pause' | 'prev' | 'next' | 'seek' | 'volume' | 'mute',
    value?: number
  ): void {
    this.emit({type: 'media:control', target, action, value});
  }

  sendSms(target: Device | null, conversationId: string, text: string): void {
    this.emit({type: 'sms:sent', target, conversationId, text});
  }

  startNewSms(target: Device | null, recipient: string, text: string): void {
    this.emit({type: 'sms:new', target, recipient, text});
  }

  sendPresentationSlide(target: Device | null, slideNumber: number): void {
    this.emit({type: 'presentation:slide', target, slideNumber});
  }

  downloadRemoteFile(target: Device | null, entry: RemoteFsEntry, fullPath: string): void {
    this.emit({type: 'sftp:download', target, entry, fullPath});
  }

  /**
   * Lê a ficha técnica local.
   * Mantém campos como null até que o bridge nativo (Electron / Capacitor) forneça a leitura real.
   */
  getLocalSpecs(hostInfo: HostMachineInfo, fallbackName: string): DeviceSpecs {
    const deviceName = hostInfo.customName || fallbackName;
    const specs: DeviceSpecs =
      hostInfo.deviceType === 'mobile'
        ? {
            deviceId: 'local-host',
            deviceName,
            deviceType: 'mobile',
            source: 'local',
            collectedAt: null,
            mobile: {
              manufacturerAndModel: null,
              androidVersion: null,
              chipsetAndArch: null,
              memoryRam: null,
              internalStorage: null,
              displayResolution: null,
              batteryCapacityAndHealth: null,
            },
          }
        : {
            deviceId: 'local-host',
            deviceName,
            deviceType: 'pc',
            source: 'local',
            collectedAt: null,
            pc: {
              osAndArch: null,
              processor: null,
              memoryRam: null,
              graphicsGpu: null,
              storage: null,
              motherboardOrModel: null,
              displayResolution: null,
            },
          };

    this.emit({type: 'specs:local_requested', specs});
    return specs;
  }

  /**
   * Solicita a ficha técnica do dispositivo pareado/conectado pela rede local.
   * Retorna null quando nenhum dispositivo conectado está disponível.
   */
  requestRemoteSpecs(device: Device | null): DeviceSpecs | null {
    if (!device || device.state !== 'connected') {
      this.emit({type: 'specs:remote_requested', target: device, specs: null});
      return null;
    }

    const specs: DeviceSpecs =
      device.deviceType === 'mobile'
        ? {
            deviceId: device.id,
            deviceName: device.name,
            deviceType: 'mobile',
            source: 'remote',
            collectedAt: null,
            mobile: {
              manufacturerAndModel: null,
              androidVersion: null,
              chipsetAndArch: null,
              memoryRam: null,
              internalStorage: null,
              displayResolution: null,
              batteryCapacityAndHealth: null,
            },
          }
        : {
            deviceId: device.id,
            deviceName: device.name,
            deviceType: 'pc',
            source: 'remote',
            collectedAt: null,
            pc: {
              osAndArch: null,
              processor: null,
              memoryRam: null,
              graphicsGpu: null,
              storage: null,
              motherboardOrModel: null,
              displayResolution: null,
            },
          };

    this.emit({type: 'specs:remote_requested', target: device, specs});
    return specs;
  }

  /** Reproduz um bipe discreto se notificações sonoras estiverem habilitadas. */
  playSubtleNotificationChime(enabled: boolean): void {
    if (!enabled || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.exponentialRampToValueAtTime(987.77, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.035, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
      window.setTimeout(() => {
        void ctx.close().catch(() => undefined);
      }, 240);
    } catch {
      // Ignore blocked Web Audio outside user gestures
    }
  }
}

export const connectService = new ConnectService();
