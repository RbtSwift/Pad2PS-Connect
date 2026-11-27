/**
 * Camada única de integração e persistência do Pad2PS Connect.
 *
 * Toda a comunicação de rede local (UDP 1716 / TCP) é delegada ao backend nativo:
 *  - Desktop (Linux/Windows): Electron IPC -> desktop/lan/*.cjs (Node)
 *  - Android: plugin Capacitor Pad2PSConnect -> Java (UDP + TCP + AES-GCM)
 *
 * Quando nenhum bridge está disponível (build web puro), o serviço permanece
 * funcional para preferências locais e registra a limitação nos Logs de Rede,
 * sem inventar dispositivos.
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
  type MediaTrackState,
  type NetworkLogEntry,
  type PluginId,
  type RemoteCommand,
  type RemoteFsEntry,
  type TransferFileType,
} from '../types/connect';
import type {PairingModalMode} from '../components/PairingModal';
import type {
  BridgeAck,
  BridgeAudioStream,
  BridgeDevice,
  BridgeEvent,
  RtcSignal,
  BridgeFilePayload,
  BridgeMediaState,
  BridgePowerInfo,
  BridgeProcess,
  BridgeSpecs,
  LanBridge,
} from './lanProtocol';

const STORAGE_KEYS = {
  generalSettings: 'pad2ps_connect_general_settings',
  automations: 'pad2ps_connect_automations',
  commands: 'pad2ps_connect_commands',
  enabledPlugins: 'pad2ps_connect_plugins',
  themeId: 'pad2ps_connect_theme',
  onboardingDone: 'pad2ps_connect_onboarding_done',
} as const;

const MAX_INLINE_FILE_BYTES = 32 * 1024 * 1024;
const SPECS_TTL_MS = 30_000;

export type ConnectServiceEvent =
  | {type: 'bridge:state'; available: boolean; kind: 'electron' | 'capacitor' | 'none'}
  | {type: 'scan:started'}
  | {type: 'scan:completed'; devices: Device[]}
  | {type: 'devices:updated'; devices: Device[]}
  | {type: 'device:updated'; device: Device}
  | {type: 'pairing:requested'; device: Device; mode: PairingModalMode}
  | {type: 'pairing:incoming'; device: Device}
  | {type: 'pairing:accepted'; device: Device}
  | {type: 'pairing:rejected'; device: Device; reason?: string}
  | {type: 'device:unpaired'; device: Device}
  | {type: 'ping:sent'; device: Device}
  | {type: 'alarm:started'; device: Device}
  | {type: 'alarm:stopped'}
  | {
      type: 'files:sent';
      target: Device | null;
      files: Array<{name: string; sizeLabel: string; fileType: TransferFileType}>;
    }
  | {
      type: 'file:progress';
      transferId: string;
      direction: 'sent' | 'received';
      name: string;
      transferred: number;
      total: number;
      progress: number;
    }
  | {type: 'file:received'; name: string; path: string}
  | {type: 'url:sent'; target: Device | null; url: string}
  | {type: 'url:received'; url: string}
  | {type: 'clipboard:synced'; target: Device | null; text: string}
  | {type: 'clipboard:received'; text: string}
  | {
      type: 'notification:received';
      app: string;
      sender: string;
      message: string;
      notifId?: string;
      packageName?: string;
      canReply?: boolean;
      actions?: Array<{index: number; title: string}>;
    }
  | {type: 'power:info:remote'; info: BridgePowerInfo}
  | {type: 'call:received'; state: 'ringing' | 'active' | 'idle'; number: string}
  | {type: 'remote:action'; target: Device | null; actionLabel: string}
  | {type: 'remote:text'; target: Device | null; text: string}
  | {type: 'remote:command'; target: Device | null; command: RemoteCommand}
  | {
      type: 'media:control';
      target: Device | null;
      action: 'play' | 'pause' | 'prev' | 'next' | 'seek' | 'volume' | 'mute';
      value?: number;
    }
  | {type: 'sms:sent'; target: Device | null; conversationId: string; text: string}
  | {type: 'sms:new'; target: Device | null; recipient: string; text: string}
  | {type: 'presentation:slide'; target: Device | null; slideNumber: number}
  | {type: 'sftp:download'; target: Device | null; entry: RemoteFsEntry; fullPath: string}
  | {type: 'specs:local_requested'; specs: DeviceSpecs}
  | {type: 'specs:remote_requested'; target: Device | null; specs: DeviceSpecs | null}
  | {type: 'log:added'; entry: NetworkLogEntry}
  | {type: 'logs:cleared'}
  | {
      type: 'action:ack';
      module: string;
      ok: boolean;
      error?: string;
      result?: unknown;
    }
  | {
      type: 'command:result';
      command: string;
      code: number;
      stdout: string;
      stderr: string;
      ok: boolean;
    }
  | {type: 'media:state'; state: MediaTrackState}
  | {type: 'module:blocked'; module: string}
  | {type: 'modules:updated'; plugins: Record<PluginId, boolean>}
  | {type: 'rtc:signal'; module: string; signal: RtcSignal}
  | {type: 'stream:audio'; status: Record<string, unknown>}
  | {type: 'automation:triggered'; triggerKey: string; actionKey: string; ok: boolean};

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

function emptySpecs(deviceType: 'pc' | 'mobile', deviceId: string, deviceName: string): DeviceSpecs {
  return deviceType === 'mobile'
    ? {
        deviceId,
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
        deviceId,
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
}

function toDevice(native: BridgeDevice): Device {
  return {
    id: native.id,
    name: native.name,
    os: native.os,
    deviceType: native.deviceType,
    kind: native.kind,
    state: native.paired ? 'connected' : native.online === false ? 'offline' : 'available',
    ip: native.ip,
    battery: typeof native.battery === 'number' ? native.battery : null,
    charging: Boolean(native.charging),
    latencyMs: native.latencyMs,
    lastSeen: new Date().toLocaleTimeString(),
    pairingCode: native.pin,
    fingerprint: native.fingerprint,
  };
}

function specsFromBridge(specs: BridgeSpecs): DeviceSpecs {
  return {
    deviceId: specs.deviceId,
    deviceName: specs.deviceName,
    deviceType: specs.deviceType,
    source: specs.source,
    collectedAt: specs.collectedAt,
    pc: specs.pc,
    mobile: specs.mobile,
  };
}

function detectNativeDeviceType(): 'pc' | 'mobile' {
  if (typeof navigator === 'undefined') return 'pc';
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes('android') || ua.includes('iphone') || ua.includes('ipad') ? 'mobile' : 'pc';
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler arquivo local'));
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

function detectBridge(): {bridge: LanBridge; kind: 'electron' | 'capacitor'} | null {
  if (typeof window === 'undefined') return null;

  const desktop = (window as unknown as {pad2psConnect?: LanBridge}).pad2psConnect;
  if (desktop && typeof desktop.start === 'function') {
    return {bridge: desktop, kind: 'electron'};
  }

  const capacitor = (
    window as unknown as {
      Capacitor?: {
        Plugins?: Record<string, unknown>;
        isNativePlatform?: () => boolean;
      };
    }
  ).Capacitor;
  const plugin = capacitor?.Plugins?.Pad2PSConnect as
    | (Omit<LanBridge, 'onEvent'> & {
        addListener?: (
          eventName: string,
          cb: (event: BridgeEvent) => void
        ) => Promise<{remove: () => Promise<void>}> | {remove: () => Promise<void>};
      })
    | undefined;

  if (plugin && typeof plugin.start === 'function') {
    // O plugin Android devolve arrays embrulhados em JSObject; normaliza aqui.
    const wrapped: LanBridge = {
      ...plugin,
      scan: async (opts?: {timeoutMs?: number}) => {
        const result = (await plugin.scan?.(opts)) as unknown;
        if (Array.isArray(result)) return result as BridgeDevice[];
        const devices = (result as {devices?: BridgeDevice[]} | null)?.devices;
        return Array.isArray(devices) ? devices : [];
      },
      getState: async () => {
        const state = (await plugin.getState!()) as {
          deviceId?: string;
          sessionPin?: string;
          devices?: BridgeDevice[];
        } | null;
        return {
          deviceId: state?.deviceId ?? '',
          sessionPin: state?.sessionPin ?? '',
          devices: state?.devices ?? [],
        };
      },
      onEvent: (cb) => {
        let removed = false;
        const handle = plugin.addListener?.('pad2psEvent', cb);
        return () => {
          if (removed) return;
          removed = true;
          void (async () => {
            const resolved = await handle;
            await resolved?.remove?.();
          })();
        };
      },
    } as LanBridge;
    return {bridge: wrapped, kind: 'capacitor'};
  }

  return null;
}

class ConnectService {
  private listeners = new Set<ConnectServiceListener>();
  private scanTimer: number | null = null;
  private logs: NetworkLogEntry[] = [];

  private bridge: LanBridge | null = null;
  private bridgeKind: 'electron' | 'capacitor' | 'none' = 'none';
  private started = false;
  private starting: Promise<void> | null = null;

  private localDeviceId = 'local-host';
  private sessionPin = '';
  private roster = new Map<string, Device>();

  private localSpecsCache: DeviceSpecs | null = null;
  private localSpecsAt = 0;
  private remoteSpecsCache = new Map<string, DeviceSpecs>();

  private pendingIncoming = new Set<string>();

  constructor() {
    void this.bootstrap();
  }

  subscribe(listener: ConnectServiceListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: ConnectServiceEvent): void {
    this.listeners.forEach((listener) => listener(event));
  }

  /* ---- Bridge lifecycle ---- */

  private async bootstrap(): Promise<void> {
    if (typeof window === 'undefined' || this.starting) return;

    this.starting = (async () => {
      const detected = detectBridge();
      if (!detected) {
        this.bridgeKind = 'none';
        this.emit({type: 'bridge:state', available: false, kind: 'none'});
        this.addLog(
          'Bridge nativo indisponível (build web): descoberta UDP, pareamento e transferências exigem o app Desktop ou Android.'
        );
        return;
      }

      this.bridge = detected.bridge;
      this.bridgeKind = detected.kind;
      this.bridge.onEvent((event) => this.handleNativeEvent(event));

      const settings = this.loadGeneralSettings();
      try {
        const result = await this.bridge.start({
          deviceName: settings.deviceName,
          deviceType: detectNativeDeviceType(),
        });
        this.started = true;
        this.localDeviceId = result.deviceId;
        this.sessionPin = result.sessionPin;
        this.emit({type: 'bridge:state', available: true, kind: this.bridgeKind});
        this.addLog(
          `Serviço local iniciado (${detected.kind}) — porta TCP ${result.tcpPort} — IPs: ${
            result.addresses.join(', ') || 'sem interface'
          }`
        );
        await this.refreshInitialState();
        await this.syncModulesFromBridge();
      } catch (error) {
        this.addLog(`Falha ao iniciar serviço local: ${(error as Error).message}`);
        this.emit({type: 'bridge:state', available: false, kind: 'none'});
      }
    })();

    await this.starting;
  }

  private async refreshInitialState(): Promise<void> {
    if (!this.bridge) return;
    try {
      const state = await this.bridge.getState();
      this.localDeviceId = state.deviceId || this.localDeviceId;
      this.sessionPin = state.sessionPin || this.sessionPin;
      state.devices.forEach((native) => this.roster.set(native.id, toDevice(native)));
      if (this.roster.size > 0) {
        this.emit({type: 'devices:updated', devices: this.getDevices()});
      }
    } catch (error) {
      this.addLog(`Falha ao ler estado do serviço local: ${(error as Error).message}`);
    }
  }

  async ensureStarted(): Promise<boolean> {
    if (!this.starting) {
      await this.bootstrap();
    } else {
      await this.starting;
    }
    return this.started && Boolean(this.bridge);
  }

  getSessionPin(): string {
    return this.sessionPin;
  }

  isNativeAvailable(): boolean {
    return this.started && Boolean(this.bridge);
  }

  private handleNativeEvent(event: BridgeEvent): void {
    switch (event.type) {
      case 'device': {
        const device = toDevice(event.device);
        this.roster.set(device.id, device);
        this.emit({type: 'devices:updated', devices: this.getDevices()});
        this.emit({type: 'device:updated', device});
        break;
      }
      case 'device:lost': {
        const current = this.roster.get(event.id);
        if (!current) break;
        const offline: Device = {...current, state: current.state === 'connected' ? 'connected' : 'offline'};
        this.roster.set(event.id, offline);
        this.emit({type: 'devices:updated', devices: this.getDevices()});
        break;
      }
      case 'pairing:incoming': {
        const device = toDevice({...event.device, paired: false});
        this.pendingIncoming.add(device.id);
        this.roster.set(device.id, device);
        this.addLog(`Solicitação de pareamento recebida de ${device.name} (${device.ip})`);
        this.emit({type: 'pairing:incoming', device});
        this.emit({type: 'devices:updated', devices: this.getDevices()});
        break;
      }
      case 'pairing:accepted': {
        const device = toDevice({...event.device, paired: true});
        this.pendingIncoming.delete(device.id);
        this.roster.set(device.id, device);
        this.addLog(`Pareamento confirmado com ${device.name} (${device.ip})`);
        this.emit({type: 'pairing:accepted', device});
        this.emit({type: 'devices:updated', devices: this.getDevices()});
        break;
      }
      case 'pairing:rejected': {
        const device = toDevice({...event.device, paired: false});
        this.pendingIncoming.delete(device.id);
        this.addLog(
          `Pareamento recusado por ${device.name}${event.reason ? `: ${event.reason}` : ''}`
        );
        this.emit({type: 'pairing:rejected', device, reason: event.reason});
        break;
      }
      case 'ping': {
        const current = this.roster.get(event.device.id) ?? toDevice(event.device);
        const updated: Device = {...current, latencyMs: event.latencyMs, lastSeen: new Date().toLocaleTimeString()};
        this.roster.set(updated.id, updated);
        this.addLog(`Ping ${updated.name}: ${event.latencyMs} ms`);
        this.emit({type: 'device:updated', device: updated});
        this.emit({type: 'devices:updated', devices: this.getDevices()});
        break;
      }
      case 'file:progress': {
        const progress = event.total > 0 ? Math.min(100, Math.round((event.transferred / event.total) * 100)) : 0;
        this.emit({
          type: 'file:progress',
          transferId: event.transferId,
          direction: event.direction,
          name: event.name,
          transferred: event.transferred,
          total: event.total,
          progress,
        });
        if (progress === 100) {
          this.addLog(
            `${event.direction === 'sent' ? 'Envio' : 'Recebimento'} concluído: ${event.name} (${event.total} bytes)`
          );
        }
        break;
      }
      case 'file:received': {
        this.addLog(`Arquivo recebido: ${event.name} -> ${event.path}`);
        this.emit({type: 'file:received', name: event.name, path: event.path});
        break;
      }
      case 'clipboard': {
        this.addLog(`Área de transferência sincronizada (${event.text.length} caracteres recebidos)`);
        this.emit({type: 'clipboard:received', text: event.text});
        break;
      }
      case 'notification': {
        const actions = Array.isArray(event.actions) ? event.actions : [];
        this.addLog(
          `Notificação espelhada — ${event.app || event.sender}: ${event.message}${
            actions.length > 0 ? ` · ${actions.length} ação(ões) rápida(s)` : ''
          }`
        );
        this.emit({
          type: 'notification:received',
          app: event.app,
          sender: event.sender,
          message: event.message,
          notifId: event.notifId,
          packageName: event.package,
          canReply: event.canReply,
          actions,
        });
        break;
      }
      case 'power:info:remote': {
        const info = event.info;
        this.addLog(
          `Energia: ${info.deviceName || info.hostname || 'par'} · MAC ${info.mac || 'n/d'} · broadcast ${info.broadcast || 'n/d'}`
        );
        this.emit({type: 'power:info:remote', info});
        break;
      }
      case 'call': {
        this.addLog(
          event.state === 'ringing'
            ? `Chamada recebida${event.number ? ` de ${event.number}` : ''}`
            : `Chamada ${event.state}${event.number ? ` (${event.number})` : ''}`
        );
        this.emit({type: 'call:received', state: event.state, number: event.number});
        break;
      }
      case 'url': {
        this.addLog(`Link recebido e aberto no navegador: ${event.url}`);
        this.emit({type: 'url:received', url: event.url});
        break;
      }
      case 'alarm': {
        this.addLog(`Alarme remoto acionado${event.device ? ` por ${event.device.name}` : ''}`);
        if (event.device) this.emit({type: 'alarm:started', device: toDevice(event.device)});
        break;
      }
      case 'specs': {
        const specs = specsFromBridge(event.specs);
        if (event.scope === 'local') {
          this.localSpecsCache = specs;
          this.localSpecsAt = Date.now();
          this.emit({type: 'specs:local_requested', specs});
        } else {
          const deviceId = event.deviceId ?? specs.deviceId;
          this.remoteSpecsCache.set(deviceId, specs);
          this.emit({
            type: 'specs:remote_requested',
            target: this.roster.get(deviceId) ?? null,
            specs,
          });
        }
        break;
      }
      case 'log':
        this.addLog(event.message);
        break;
      case 'command:result': {
        const output = (event.stdout || event.stderr || '').trim().slice(0, 400);
        this.addLog(
          `Comando remoto "${event.command}" → exit ${event.code}${output ? `: ${output}` : ''}`
        );
        this.emit({
          type: 'command:result',
          command: event.command,
          code: event.code,
          stdout: event.stdout,
          stderr: event.stderr,
          ok: event.ok,
        });
        break;
      }
      case 'action:ack': {
        if (event.ok === false) {
          this.addLog(`Ação do módulo ${event.module} recusada: ${event.error || 'erro'}`);
        }
        this.emit({type: 'action:ack', module: event.module, ok: event.ok, error: event.error, result: event.result});
        break;
      }
      case 'media:state':
        this.emitMediaState(event.state);
        break;
      case 'modules:updated':
        this.applyModules(event.modules);
        break;
      case 'rtc:signal':
        this.emit({type: 'rtc:signal', module: event.module, signal: event.signal});
        break;
      case 'stream:audio':
        this.emit({type: 'stream:audio', status: event.status || {}});
        break;
      case 'module:blocked':
        this.addLog(`Pacote do módulo ${event.module} recusado: módulo desativado.`);
        this.emit({type: 'module:blocked', module: event.module});
        break;
      case 'automation:triggered':
        this.addLog(`Automação ${event.triggerKey} → ${event.actionKey}: ${event.ok ? 'executada' : 'falhou'}`);
        this.emit({type: 'automation:triggered', triggerKey: event.triggerKey, actionKey: event.actionKey, ok: event.ok});
        break;
      case 'error':
        this.addLog(`Erro: ${event.message}`);
        break;
      default:
        break;
    }
  }

  private getDevices(): Device[] {
    return [...this.roster.values()];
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
    if (this.started && this.bridge) {
      void this.bridge
        .start({deviceName: settings.deviceName, deviceType: detectNativeDeviceType()})
        .catch(() => undefined);
    }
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
    const saved = safeReadJson<Partial<Record<PluginId, boolean>>>(STORAGE_KEYS.enabledPlugins, {});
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

  /* ---- Diagnostic Network Logs ---- */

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

  /* ---- LAN discovery ---- */

  scanNetwork(knownDevices: Device[], onDone: (discovered: Device[]) => void): void {
    this.emit({type: 'scan:started'});

    if (!this.started || !this.bridge) {
      if (this.scanTimer !== null) window.clearTimeout(this.scanTimer);
      this.scanTimer = window.setTimeout(() => {
        this.scanTimer = null;
        this.emit({type: 'scan:completed', devices: knownDevices});
        onDone(knownDevices);
      }, 400);
      return;
    }

    const bridge = this.bridge;
    void bridge
      .scan()
      .then((found) => {
        const merged = this.mergeRoster(found, knownDevices);
        this.addLog(
          `Varredura UDP 1716 concluída: ${found.length} dispositivo(s) anunciando na rede local`
        );
        this.emit({type: 'devices:updated', devices: merged});
        this.emit({type: 'scan:completed', devices: merged});
        onDone(merged);
      })
      .catch((error: Error) => {
        this.addLog(`Falha na varredura UDP: ${error.message}`);
        this.emit({type: 'scan:completed', devices: knownDevices});
        onDone(knownDevices);
      });
  }

  private mergeRoster(found: BridgeDevice[], known: Device[]): Device[] {
    const merged = new Map<string, Device>();
    known.forEach((device) => merged.set(device.id, device));
    found.forEach((native) => {
      const previous = merged.get(native.id);
      const device = toDevice(native);
      merged.set(native.id, {
        ...device,
        latencyMs: previous?.latencyMs ?? device.latencyMs,
        state: device.state === 'available' && previous?.state === 'connected' ? 'connected' : device.state,
      });
    });
    found.forEach((native) => this.roster.set(native.id, merged.get(native.id) as Device));
    return [...merged.values()];
  }

  /* ---- Pairing ---- */

  requestPairing(device: Device, mode: PairingModalMode): void {
    this.emit({type: 'pairing:requested', device, mode});
  }

  /**
   * Inicia a sessão de pareamento: o backend deriva o mesmo código SAS dos dois
   * lados e emite `pairing:incoming` para abrir a confirmação.
   */
  async startPairing(target: {
    deviceId: string;
    ip?: string;
    port?: number;
    deviceName?: string;
    pairToken?: string;
  }): Promise<void> {
    if (!this.started || !this.bridge) {
      this.addLog('Pareamento indisponível: bridge nativo ausente.');
      throw new Error('Bridge nativo indisponível para pareamento');
    }
    await this.bridge.pair({
      deviceId: target.deviceId,
      ip: target.ip,
      port: target.port,
      deviceName: target.deviceName,
      pairToken: target.pairToken,
    });
    this.addLog(
      `Conexão TCP estabelecida com ${target.deviceId} — código de verificação derivado da sessão`
    );
  }

  /** O bridge atual oferece leitor nativo de QR (CameraX no Android)? */
  hasNativeQrScanner(): boolean {
    return Boolean(this.bridge && this.started && typeof this.bridge.scanQrCode === 'function');
  }

  /** Leitor nativo de QR (Android). `null` quando o bridge não oferece scanner nativo. */
  async scanNativeQr(): Promise<string | null> {
    if (!this.bridge || !this.started || typeof this.bridge.scanQrCode !== 'function') return null;
    const result = await this.bridge.scanQrCode();
    return result && typeof result.text === 'string' ? result.text : null;
  }

  /** Grava .txt/.pdf direto em Downloads/Pad2PS-Connect (MediaStore no Android). */
  async saveReport(name: string, mimeType: string, dataBase64: string): Promise<boolean> {
    if (!this.bridge || !this.started || typeof this.bridge.saveReport !== 'function') return false;
    try {
      const result = await this.bridge.saveReport({name, mimeType, dataBase64});
      if (result?.path) this.addLog(`Relatório gravado em ${result.path}`);
      return result?.ok !== false;
    } catch (error) {
      this.addLog(`Falha ao gravar relatório: ${(error as Error).message}`);
      return false;
    }
  }

  /** Pede ao Android as permissões de mídia/SMS/telefone/localização quando aplicável. */
  async requestAndroidPermissions(
    kind: 'media' | 'sms' | 'phone' | 'location'
  ): Promise<void> {
    if (!this.bridge) return;
    const method =
      kind === 'media'
        ? this.bridge.requestMediaPermissions
        : kind === 'sms'
        ? this.bridge.requestSmsPermissions
        : kind === 'phone'
        ? this.bridge.requestPhonePermissions
        : this.bridge.requestLocationPermissions;
    try {
      await method?.call(this.bridge);
    } catch (error) {
      this.addLog(`Falha ao solicitar permissão (${kind}): ${(error as Error).message}`);
    }
  }

  async notificationAccessGranted(): Promise<boolean> {
    try {
      return Boolean((await this.bridge?.notificationAccess?.())?.granted);
    } catch {
      return false;
    }
  }

  async openNotificationSettings(): Promise<void> {
    await this.bridge?.openNotificationSettings?.();
  }

  async allFilesAccessGranted(): Promise<boolean> {
    try {
      return Boolean((await this.bridge?.allFilesAccess?.())?.granted);
    } catch {
      return false;
    }
  }

  async openAllFilesAccessSettings(): Promise<void> {
    await this.bridge?.openAllFilesAccessSettings?.();
  }

  async currentWifiSsid(): Promise<string> {
    try {
      return (await this.bridge?.wifiSsid?.())?.ssid ?? '';
    } catch {
      return '';
    }
  }

  /** Endereço local (IP + porta TCP) para o QR Code de pareamento. */
  async getLocalEndpoint(): Promise<{
    ip: string;
    port: number;
    deviceId: string;
    deviceName: string;
    pairToken: string;
  } | null> {
    if (!this.started || !this.bridge || typeof this.bridge.localEndpoint !== 'function') return null;
    try {
      const endpoint = await this.bridge.localEndpoint();
      if (!endpoint || !endpoint.ip || !endpoint.port) return null;
      return {...endpoint, pairToken: endpoint.pairToken ?? ''};
    } catch {
      return null;
    }
  }

  async acceptPairing(device: Device): Promise<Device> {
    if (!this.started || !this.bridge) {
      this.addLog('Pareamento indisponível: bridge nativo ausente.');
      throw new Error('Bridge nativo indisponível para pareamento');
    }

    const result = await this.bridge.acceptPairing({deviceId: device.id});

    if (!result || result.ok === false) {
      const reason = result?.error ?? 'O outro aparelho não confirmou o código';
      this.addLog(`Pareamento com ${device.name} falhou: ${reason}`);
      this.emit({type: 'pairing:rejected', device, reason});
      throw new Error(reason);
    }

    const connected = toDevice({...(result.device ?? this.toBridge(device)), paired: true});
    connected.state = 'connected';
    this.pendingIncoming.delete(device.id);
    this.roster.set(connected.id, connected);
    this.addLog(`Chaves trocadas e pareamento concluído com ${connected.name} (${connected.ip})`);
    this.emit({type: 'pairing:accepted', device: connected});
    this.emit({type: 'devices:updated', devices: this.getDevices()});
    return connected;
  }

  async rejectPairing(device: Device): Promise<void> {
    this.pendingIncoming.delete(device.id);
    if (this.bridge && this.started) {
      try {
        await this.bridge.rejectPairing({deviceId: device.id});
      } catch {
        // Registro é apenas informativo; a sessão remota expira sozinha.
      }
    }
    this.emit({type: 'pairing:rejected', device});
  }

  async unpairDevice(device: Device): Promise<Device> {
    if (this.bridge && this.started) {
      try {
        await this.bridge.unpair({deviceId: device.id});
      } catch (error) {
        this.addLog(`Falha ao remover pareamento de ${device.name}: ${(error as Error).message}`);
      }
    }
    const available: Device = {...device, state: 'available'};
    this.roster.set(available.id, available);
    this.emit({type: 'device:unpaired', device: available});
    this.emit({type: 'devices:updated', devices: this.getDevices()});
    return available;
  }

  private toBridge(device: Device): BridgeDevice {
    return {
      id: device.id,
      name: device.name,
      deviceType: device.deviceType,
      kind: device.kind,
      os: device.os,
      ip: device.ip,
      port: 0,
      fingerprint: device.fingerprint,
      pin: device.pairingCode,
      battery: device.battery,
      charging: device.charging,
      paired: device.state === 'connected',
    };
  }

  /* ---- Ping & Find device ---- */

  sendPing(device: Device): void {
    this.emit({type: 'ping:sent', device});
    if (!this.bridge || !this.started) {
      this.addLog(`Ping não enviado: bridge nativo ausente (${device.name}).`);
      return;
    }
    void this.bridge.ping({deviceId: device.id}).catch((error: Error) => {
      this.addLog(`Ping para ${device.name} falhou: ${error.message}`);
    });
  }

  ringDevice(device: Device): void {
    this.emit({type: 'alarm:started', device});
    if (!this.bridge || !this.started) {
      this.addLog(`Alarme não enviado: bridge nativo ausente (${device.name}).`);
      return;
    }
    void this.bridge.ring({deviceId: device.id, durationMs: 20_000}).catch((error: Error) => {
      this.addLog(`Alarme em ${device.name} falhou: ${error.message}`);
    });
  }

  stopRinging(): void {
    if (this.bridge && this.started) {
      void this.bridge.stopRing().catch(() => undefined);
    }
    this.emit({type: 'alarm:stopped'});
  }

  /* ---- Transfers ---- */

  async sendFiles(
    target: Device | null,
    files: Array<{name: string; sizeLabel: string; fileType: TransferFileType; file?: File}>
  ): Promise<void> {
    this.emit({
      type: 'files:sent',
      target,
      files: files.map(({name, sizeLabel, fileType}) => ({name, sizeLabel, fileType})),
    });

    if (!target) {
      this.addLog('Envio cancelado: nenhum dispositivo conectado selecionado.');
      return;
    }
    if (!this.bridge || !this.started) {
      this.addLog('Envio cancelado: bridge nativo ausente (build web).');
      return;
    }

    const payloads: BridgeFilePayload[] = [];
    for (const entry of files) {
      const file = entry.file;
      if (!file) continue;
      const nativePath = this.bridge.getFilePath?.(file) ?? null;
      if (nativePath) {
        payloads.push({name: file.name, path: nativePath, size: file.size});
      } else if (file.size <= MAX_INLINE_FILE_BYTES) {
        payloads.push({name: file.name, size: file.size, data: await fileToBase64(file)});
      } else {
        this.addLog(
          `Arquivo grande demais para envio inline (${entry.name}): use o app Desktop para streams direto do disco.`
        );
      }
    }

    if (payloads.length === 0) {
      this.addLog('Nenhum arquivo válido para enviar.');
      return;
    }

    try {
      await this.bridge.sendFiles({deviceId: target.id, files: payloads});
      this.addLog(`Transferência iniciada para ${target.name}: ${payloads.length} arquivo(s).`);
    } catch (error) {
      this.addLog(`Falha ao enviar arquivos para ${target.name}: ${(error as Error).message}`);
    }
  }

  sendUrl(target: Device | null, url: string): void {
    this.emit({type: 'url:sent', target, url});
    this.dispatchText(target, 'url', url);
  }

  syncClipboard(target: Device | null, text: string): void {
    this.emit({type: 'clipboard:synced', target, text});
    if (this.bridge && this.started) {
      void this.bridge.writeClipboard({text}).catch(() => undefined);
    }
    this.dispatchText(target, 'clipboard', text);
  }

  setClipboardAutoSync(enabled: boolean): void {
    if (this.bridge && this.started) {
      void this.bridge.startClipboardSync({enabled});
      this.addLog(`Sincronização automática de clipboard ${enabled ? 'ativada' : 'desativada'}.`);
    }
  }

  async writeClipboard(text: string): Promise<void> {
    if (this.bridge && this.started) {
      await this.bridge.writeClipboard({text});
    }
  }

  /** Abre a pasta real de downloads no gerenciador de arquivos do sistema. */
  async openDownloadsFolder(): Promise<void> {
    if (this.bridge && this.started && typeof this.bridge.openDownloads === 'function') {
      try {
        const result = await this.bridge.openDownloads();
        if (typeof result === 'string' && result) {
          this.addLog(`Falha ao abrir a pasta de downloads: ${result}`);
        }
      } catch (error) {
        this.addLog(`Falha ao abrir a pasta de downloads: ${(error as Error).message}`);
      }
      return;
    }
    this.addLog('Abrir pasta disponível apenas no app Desktop (Downloads/Pad2PS Connect).');
  }

  private dispatchText(
    target: Device | null,
    kind: 'clipboard' | 'url' | 'input' | 'command' | 'media' | 'shortcut' | 'slide' | 'sms' | 'filedownload',
    text?: string,
    value?: number
  ): void {
    if (!target) {
      this.addLog('Ação remota ignorada: nenhum dispositivo selecionado.');
      return;
    }
    if (!this.bridge || !this.started) {
      this.addLog(`Ação "${kind}" não enviada: bridge nativo ausente.`);
      return;
    }
    void this.bridge
      .sendText({deviceId: target.id, kind, text, value})
      .then((ack) => {
        if (!ack) return;
        if (ack.ok === false) {
          this.addLog(
            `Ação "${kind}" recusada por ${target.name}: ${
              ack.error === 'module_disabled'
                ? 'módulo desativado no outro dispositivo'
                : ack.error || 'erro desconhecido'
            }`
          );
          this.emit({
            type: 'action:ack',
            module: ack.module ?? kind,
            ok: false,
            error: ack.error,
            result: ack.result,
          });
        }
      })
      .catch((error: Error) => {
        this.addLog(`Falha ao enviar "${kind}" para ${target.name}: ${error.message}`);
      });
  }

  sendTouchpadAction(target: Device | null, actionLabel: string): void {
    this.emit({type: 'remote:action', target, actionLabel});
    this.dispatchText(target, 'shortcut', actionLabel);
  }

  sendRemoteText(target: Device | null, text: string): void {
    this.emit({type: 'remote:text', target, text});
    this.dispatchText(target, 'input', text);
  }

  executeRemoteCommand(target: Device | null, command: RemoteCommand): void {
    this.emit({type: 'remote:command', target, command});
    this.dispatchText(target, 'command', command.command);
  }

  controlMedia(
    target: Device | null,
    action: 'play' | 'pause' | 'prev' | 'next' | 'seek' | 'volume' | 'mute',
    value?: number
  ): void {
    this.emit({type: 'media:control', target, action, value});
    this.dispatchText(target, 'media', action, value);
  }

  sendSms(target: Device | null, conversationId: string, text: string): void {
    this.emit({type: 'sms:sent', target, conversationId, text});
    this.dispatchText(target, 'sms', text);
  }

  startNewSms(target: Device | null, recipient: string, text: string): void {
    this.emit({type: 'sms:new', target, recipient, text});
    this.dispatchText(target, 'sms', `${recipient}: ${text}`);
  }

  sendPresentationSlide(target: Device | null, slideNumber: number): void {
    this.emit({type: 'presentation:slide', target, slideNumber});
    this.dispatchText(target, 'slide', String(slideNumber), slideNumber);
  }

  downloadRemoteFile(target: Device | null, entry: RemoteFsEntry, fullPath: string): void {
    this.emit({type: 'sftp:download', target, entry, fullPath});
    this.dispatchText(target, 'filedownload', fullPath);
  }

  /* ---- Módulos (estado autoritativo no backend nativo) ---- */

  /** PluginId da interface -> módulo do protocolo LAN. */
  private static readonly MODULE_BY_PLUGIN: Record<PluginId, string> = {
    fileTransfer: 'files',
    clipboard: 'clipboard',
    touchpad: 'input',
    mediaControl: 'media',
    notifications: 'notifications',
    sms: 'sms',
    remoteCommands: 'commands',
    presentation: 'input',
    fileBrowser: 'files',
    automations: 'automations',
    deviceSpecs: 'specs',
    taskManager: 'taskManager',
    powerSession: 'powerSession',
    deviceFinder: 'deviceFinder',
    appAudioMixer: 'appAudioMixer',
    richNotifications: 'richNotifications',
    remoteFileBrowser: 'remoteFileBrowser',
    wirelessAudioSink: 'wirelessAudioSink',
    remoteCameraMic: 'remoteCameraMic',
    screenMirror: 'screenMirror',
  };

  /** Ativa/desativa um módulo no backend; o gate vale para pacotes recebidos e enviados. */
  async setModuleEnabled(pluginId: PluginId, enabled: boolean): Promise<void> {
    const moduleId = ConnectService.MODULE_BY_PLUGIN[pluginId];
    const local = {...this.loadEnabledPlugins(), [pluginId]: enabled};
    this.saveEnabledPlugins(local);
    if (!moduleId) return;
    if (!this.bridge || !this.started || typeof this.bridge.setModules !== 'function') {
      this.addLog(
        `Bridge sem controle de módulos: "${pluginId}" ficou salvo apenas nesta interface.`
      );
      return;
    }
    try {
      const modules = await this.bridge.setModules({modules: {[moduleId]: enabled}});
      this.applyModules(modules);
      this.addLog(`Módulo ${moduleId} ${enabled ? 'ativado' : 'desativado'} no barramento LAN.`);
    } catch (error) {
      this.addLog(`Falha ao alterar o módulo ${moduleId}: ${(error as Error).message}`);
    }
  }

  private applyModules(modules: Record<string, boolean> | null | undefined): void {
    if (!modules || typeof modules !== 'object') return;
    const next = {...this.loadEnabledPlugins()};
    let changed = false;
    (Object.entries(ConnectService.MODULE_BY_PLUGIN) as Array<[PluginId, string]>).forEach(
      ([pluginId, moduleId]) => {
        const value = modules[moduleId];
        if (typeof value === 'boolean' && next[pluginId] !== value) {
          next[pluginId] = value;
          changed = true;
        }
      }
    );
    if (!changed) return;
    this.saveEnabledPlugins(next);
    this.emit({type: 'modules:updated', plugins: next});
  }

  private async syncModulesFromBridge(): Promise<void> {
    if (!this.bridge || typeof this.bridge.getModules !== 'function') return;
    try {
      const raw = await this.bridge.getModules();
      const modules =
        raw && typeof raw === 'object' && 'modules' in raw
          ? (raw as {modules: Record<string, boolean>}).modules
          : (raw as Record<string, boolean>);
      this.applyModules(modules);
    } catch (error) {
      this.addLog(`Falha ao ler os módulos do backend: ${(error as Error).message}`);
    }
  }

  /** Envia as regras de automação para o backend, que as avalia e executa. */
  async syncAutomations(rules: AutomationRule[]): Promise<void> {
    if (!this.bridge || !this.started || typeof this.bridge.setAutomations !== 'function') return;
    try {
      await this.bridge.setAutomations({rules});
      this.addLog(`Automações sincronizadas com o backend: ${rules.filter((r) => r.enabled).length} ativa(s).`);
    } catch (error) {
      this.addLog(`Falha ao sincronizar automações: ${(error as Error).message}`);
    }
  }

  /** Sincroniza a lista de comandos cadastrados com o backend (executados no shell real). */
  async syncCommands(commands: RemoteCommand[]): Promise<void> {
    if (!this.bridge || !this.started || typeof this.bridge.setCommands !== 'function') return;
    try {
      await this.bridge.setCommands({commands});
    } catch (error) {
      this.addLog(`Falha ao sincronizar comandos: ${(error as Error).message}`);
    }
  }

  /** Lê o estado real de reprodução (MPRIS no Linux, MediaSession no Android). */
  async refreshMediaState(): Promise<void> {
    if (!this.bridge || typeof this.bridge.mediaState !== 'function') return;
    try {
      const state = await this.bridge.mediaState();
      this.emitMediaState(state);
    } catch (error) {
      this.addLog(`Falha ao ler o estado de mídia: ${(error as Error).message}`);
    }
  }

  /* ---- Módulos opcionais da Fase 2 ---- */

  /** Executa uma ação de módulo (processos, energia, lanterna, mixer, notificações). */
  async moduleAction(
    target: Device | null,
    actionType: string,
    fields: Record<string, unknown> = {},
    timeoutMs?: number
  ): Promise<BridgeAck> {
    if (!target) {
      this.addLog(`Ação "${actionType}" ignorada: nenhum dispositivo selecionado.`);
      return {ok: false, error: 'no_target'};
    }
    if (!this.bridge || !this.started || typeof this.bridge.moduleAction !== 'function') {
      this.addLog(`Ação "${actionType}" indisponível: bridge nativo sem suporte a módulos.`);
      return {ok: false, error: 'bridge_unavailable'};
    }
    try {
      const ack = await this.bridge.moduleAction({deviceId: target.id, actionType, fields, timeoutMs});
      if (ack.ok === false) {
        this.addLog(
          `Ação "${actionType}" recusada por ${target.name}: ${
            ack.error === 'module_disabled'
              ? 'módulo desativado no outro dispositivo'
              : ack.error || 'erro desconhecido'
          }`
        );
      }
      return ack;
    } catch (error) {
      const message = (error as Error).message;
      this.addLog(`Falha na ação "${actionType}" em ${target.name}: ${message}`);
      return {ok: false, error: message};
    }
  }

  /* ---------------- Fase 3: streaming e arquivos remotos ---------------- */

  /** Envia offer/answer/candidate WebRTC ao par (o gate do módulo é aplicado nos dois lados). */
  async sendRtcSignal(
    target: Device | null,
    module: 'screen' | 'camera' | 'audio',
    signal: RtcSignal
  ): Promise<BridgeAck> {
    return this.moduleAction(target, `rtc:${module}`, {signal}, 12_000);
  }

  /** Controle local dos recursos de streaming do Desktop. */
  async streamControl(
    action: string,
    fields: Record<string, unknown> = {}
  ): Promise<Record<string, unknown>> {
    if (!this.bridge || typeof this.bridge.streamControl !== 'function') {
      return {ok: false, error: 'streaming_requires_desktop'};
    }
    try {
      return await this.bridge.streamControl({action, ...fields});
    } catch (error) {
      return {ok: false, error: (error as Error).message};
    }
  }

  async desktopSources(): Promise<{id: string; name: string; displayId: string; thumbnail: string}[]> {
    if (!this.bridge || typeof this.bridge.desktopSources !== 'function') return [];
    try {
      return await this.bridge.desktopSources();
    } catch {
      return [];
    }
  }

  async selectCaptureSource(sourceId: string): Promise<void> {
    if (!this.bridge || typeof this.bridge.selectCaptureSource !== 'function') return;
    try {
      await this.bridge.selectCaptureSource({sourceId});
    } catch {
      /* seleção inválida: o main usa a tela principal */
    }
  }

  /** Receptor de áudio UDP do celular (Android); no Desktop é no-op. */
  async audioReceiver(
    action: 'start' | 'stop' | 'status',
    fields: {port?: number; bufferMs?: number} = {}
  ): Promise<Record<string, unknown>> {
    if (!this.bridge || typeof this.bridge.audioReceiver !== 'function') {
      return {ok: false, error: 'apenas_android'};
    }
    try {
      return await this.bridge.audioReceiver({action, ...fields});
    } catch (error) {
      return {ok: false, error: (error as Error).message};
    }
  }

  async storageStatus(): Promise<{granted: boolean; hint?: string}> {
    if (!this.bridge || typeof this.bridge.storageStatus !== 'function') {
      return {granted: true};
    }
    try {
      return await this.bridge.storageStatus();
    } catch {
      return {granted: false};
    }
  }

  /** MAC/IP/broadcast deste computador (Wake-on-LAN e sessão). */
  async localPowerInfo(): Promise<BridgePowerInfo | null> {
    if (!this.bridge || typeof this.bridge.localPowerInfo !== 'function') return null;
    try {
      return await this.bridge.localPowerInfo();
    } catch (error) {
      this.addLog(`Falha ao ler o endereço de rede local: ${(error as Error).message}`);
      return null;
    }
  }

  /** Android: envia Magic Packet direto, sem depender da sessão com o PC. */
  async wakeOnLan(mac: string, broadcast?: string): Promise<BridgeAck> {
    if (!this.bridge || typeof this.bridge.wakeOnLan !== 'function') {
      return {ok: false, error: 'wol_requires_android'};
    }
    try {
      const ack = await this.bridge.wakeOnLan({mac, broadcast});
      this.addLog(
        ack.ok === false
          ? `Wake-on-LAN falhou: ${ack.error || 'erro desconhecido'}`
          : `Magic Packet enviado para ${mac} (${broadcast || '255.255.255.255'})`
      );
      return ack;
    } catch (error) {
      return {ok: false, error: (error as Error).message};
    }
  }

  /** Executa a ação rápida de uma notificação no Android (ou dispensa nos dois). */
  async sendRichAction(
    target: Device | null,
    payload: {notifId: string; packageName?: string; actionIndex?: number; replyText?: string}
  ): Promise<BridgeAck> {
    if (!target) return {ok: false, error: 'no_target'};
    if (!this.bridge || typeof this.bridge.sendRichAction !== 'function') {
      return {ok: false, error: 'bridge_unavailable'};
    }
    try {
      const ack = await this.bridge.sendRichAction({deviceId: target.id, ...payload});
      if (ack.ok === false) {
        this.addLog(`Ação da notificação recusada: ${ack.error || 'erro desconhecido'}`);
      }
      return ack;
    } catch (error) {
      return {ok: false, error: (error as Error).message};
    }
  }

  /** Tipagem auxiliar para os consumidores da UI. */
  static processListOf(ack: BridgeAck): BridgeProcess[] {
    const result = ack.result as {processes?: BridgeProcess[]} | null;
    return result && Array.isArray(result.processes) ? result.processes : [];
  }

  static audioStreamsOf(ack: BridgeAck): BridgeAudioStream[] {
    const result = ack.result as {streams?: BridgeAudioStream[]} | null;
    return result && Array.isArray(result.streams) ? result.streams : [];
  }

  private emitMediaState(state: BridgeMediaState | null): void {
    if (!state) return;
    const mapped: MediaTrackState = {
      title: state.title || '',
      artist: state.artist || '',
      source: state.player || state.album || '',
      durationSec: Math.round(state.durationSec || 0),
      positionSec: Math.round(state.positionSec || 0),
      isPlaying: Boolean(state.playing) || /playing/i.test(String(state.status || '')),
      volume: Math.round(Number(state.volume) || 0),
      muted: Boolean(state.muted),
    };
    this.emit({type: 'media:state', state: mapped});
  }

  /* ---- Device specifications ---- */

  /**
   * Ficha técnica local (leitura real no backend: os/CPU/RAM/GPU/disco/bateria).
   * Retorna o último instantâneo e agenda uma nova leitura quando expirado.
   */
  getLocalSpecs(hostInfo: HostMachineInfo, fallbackName: string): DeviceSpecs {
    const deviceName = hostInfo.customName || fallbackName || 'Pad2PS Connect';
    const base =
      this.localSpecsCache && this.localSpecsCache.deviceType === hostInfo.deviceType
        ? {...this.localSpecsCache}
        : emptySpecs(hostInfo.deviceType, this.localDeviceId, deviceName);

    const specs: DeviceSpecs = {
      ...base,
      deviceId: this.localDeviceId,
      deviceName,
      deviceType: hostInfo.deviceType,
      source: 'local',
    };

    if (Date.now() - this.localSpecsAt > SPECS_TTL_MS) {
      void this.refreshLocalSpecs();
    }

    this.emit({type: 'specs:local_requested', specs});
    return specs;
  }

  private async refreshLocalSpecs(): Promise<void> {
    if (!this.bridge || !this.started) return;
    this.localSpecsAt = Date.now();
    try {
      const specs = await this.bridge.getLocalSpecs();
      const parsed = specsFromBridge(specs);
      parsed.source = 'local';
      this.localSpecsCache = parsed;
      this.localSpecsAt = Date.now();
      this.emit({type: 'specs:local_requested', specs: parsed});
    } catch (error) {
      this.addLog(`Falha ao ler especificações locais: ${(error as Error).message}`);
    }
  }

  requestRemoteSpecs(device: Device | null): DeviceSpecs | null {
    if (!device || device.state !== 'connected') {
      this.emit({type: 'specs:remote_requested', target: device, specs: null});
      return null;
    }

    const cached = this.remoteSpecsCache.get(device.id);
    if (cached) {
      this.emit({type: 'specs:remote_requested', target: device, specs: cached});
      return cached;
    }

    if (this.bridge && this.started) {
      void this.bridge
        .requestRemoteSpecs({deviceId: device.id})
        .then((specs) => {
          if (!specs) return;
          const parsed = specsFromBridge(specs);
          parsed.source = 'remote';
          this.remoteSpecsCache.set(device.id, parsed);
          this.emit({type: 'specs:remote_requested', target: device, specs: parsed});
        })
        .catch((error: Error) => {
          this.addLog(`Falha ao solicitar especificações de ${device.name}: ${error.message}`);
        });
    }

    const skeleton = emptySpecs(device.deviceType, device.id, device.name);
    skeleton.source = 'remote';
    return skeleton;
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
