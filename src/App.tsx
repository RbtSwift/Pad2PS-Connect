/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useRef, useState} from 'react';
import {AppAudioMixerModule} from './components/AppAudioMixerModule';
import {DeviceFinderModule} from './components/DeviceFinderModule';
import {FindDeviceModal} from './components/FindDeviceModal';
import {PowerSessionModule} from './components/PowerSessionModule';
import {RichNotificationsModule} from './components/RichNotificationsModule';
import {TaskManagerModule} from './components/TaskManagerModule';
import {OnboardingModal} from './components/OnboardingModal';
import {
  PairingModal,
  type HostEndpoint,
  type PairingModalMode,
  type ScannedPairPayload,
} from './components/PairingModal';
import {PluginSettingsModal} from './components/PluginSettingsModal';
import {ToastStack} from './components/ToastStack';
import {
  applyNeonThemeToDocument,
  DEFAULT_THEME_ID,
  getThemeById,
} from './data/themes';
import {useI18n} from './i18n';
import {DesktopLayout} from './layouts/DesktopLayout';
import {MobileLayout} from './layouts/MobileLayout';
import {connectService} from './services/connectService';
import {
  DEFAULT_ENABLED_PLUGINS,
  INITIAL_CLIPBOARD_TEXT,
  INITIAL_DEVICES,
  INITIAL_MEDIA_STATE,
  INITIAL_NOTIFICATIONS,
  INITIAL_REMOTE_FILES,
  INITIAL_SMS_CONVERSATIONS,
  INITIAL_TRANSFERS,
  detectLocalHostInfo,
  type AudioStreamInfo,
  type AutomationActionKey,
  type AutomationRule,
  type AutomationTriggerKey,
  type Device,
  type DeviceSpecs,
  type GeneralSettings,
  type HostMachineInfo,
  type MediaTrackState,
  type MobileTab,
  type NetworkLogEntry,
  type NotificationItem,
  type PluginId,
  type PowerInfo,
  type ProcessSnapshot,
  type RemoteCommand,
  type RemoteFsEntry,
  type SmsConversation,
  type ToastMessage,
  type TransferFileType,
  type TransferItem,
} from './types/connect';

function detectTransferType(fileName: string): TransferFileType {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'apk') return 'apk';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return 'png';
  if (['mp4', 'mkv', 'webm', 'mov'].includes(ext)) return 'mp4';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'zip';
  return 'pdf';
}

function formatTransferBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    const mql = window.matchMedia('(max-width: 767px)');
    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    setIsMobile(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

export default function App() {
  const {t, fmt} = useI18n();
  const isMobile = useIsMobileViewport();
  const [mobileTab, setMobileTab] = useState<MobileTab>('home');

  // Persisted Preferences (via connectService / localStorage)
  const [themeId, setThemeId] = useState<string>(() =>
    connectService.loadThemeId(DEFAULT_THEME_ID)
  );
  const [generalSettings, setGeneralSettings] = useState<GeneralSettings>(() =>
    connectService.loadGeneralSettings()
  );
  const [enabledPlugins, setEnabledPlugins] = useState<Record<PluginId, boolean>>(() =>
    connectService.loadEnabledPlugins()
  );
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>(() =>
    connectService.loadAutomations()
  );
  const [commands, setCommands] = useState<RemoteCommand[]>(() =>
    connectService.loadRemoteCommands()
  );

  // Dynamic Host Identity & Ephemeral Session Code
  const [hostInfo, setHostInfo] = useState<HostMachineInfo>(() =>
    detectLocalHostInfo(connectService.loadGeneralSettings().deviceName)
  );
  const [hostEndpoint, setHostEndpoint] = useState<HostEndpoint | null>(null);

  // Zero-Data Device Roster
  const [devices, setDevices] = useState<Device[]>(INITIAL_DEVICES);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // Modals
  const [isPairingModalOpen, setIsPairingModalOpen] = useState(false);
  const [pairingTarget, setPairingTarget] = useState<Device | null>(null);
  const [pairingMode, setPairingMode] = useState<PairingModalMode>('code');
  const [alarmTarget, setAlarmTarget] = useState<Device | null>(null);
  const [isPluginsModalOpen, setIsPluginsModalOpen] = useState(false);
  const [settingsModalTab, setSettingsModalTab] = useState<'general' | 'modules'>('general');
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(
    () => !connectService.hasCompletedOnboarding()
  );
  const [networkLogs, setNetworkLogs] = useState<NetworkLogEntry[]>(() =>
    connectService.getLogs()
  );

  // Modules & Feature State (Zero-Data Initial State)
  const [transfers, setTransfers] = useState<TransferItem[]>(INITIAL_TRANSFERS);
  const [clipboardText, setClipboardText] = useState(INITIAL_CLIPBOARD_TEXT);
  const [clipboardAutoSync, setClipboardAutoSync] = useState(true);

  useEffect(() => {
    connectService.setClipboardAutoSync(clipboardAutoSync);
  }, [clipboardAutoSync]);

  const [media, setMedia] = useState<MediaTrackState>(INITIAL_MEDIA_STATE);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [smsConversations, setSmsConversations] = useState<SmsConversation[]>(
    INITIAL_SMS_CONVERSATIONS
  );
  const [pauseMediaOnCall, setPauseMediaOnCall] = useState(true);
  const [incomingCallActive, setIncomingCallActive] = useState(false);
  const wasPlayingBeforeCallRef = useRef(false);

  const [remoteFiles] = useState<RemoteFsEntry[]>(INITIAL_REMOTE_FILES);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [localPowerInfo, setLocalPowerInfo] = useState<PowerInfo | null>(null);

  const activeTheme = getThemeById(themeId);

  useEffect(() => {
    applyNeonThemeToDocument(activeTheme);
    connectService.saveThemeId(activeTheme.id);
  }, [activeTheme]);

  // Keep localStorage synced when automations, commands, plugins, or general settings change
  useEffect(() => {
    connectService.saveAutomations(automationRules);
    void connectService.syncAutomations(automationRules);
  }, [automationRules]);

  useEffect(() => {
    connectService.saveRemoteCommands(commands);
    void connectService.syncCommands(commands);
  }, [commands]);

  useEffect(() => {
    connectService.saveEnabledPlugins(enabledPlugins);
  }, [enabledPlugins]);

  // Keep host info synced with custom deviceName & navigator.onLine
  useEffect(() => {
    const syncNetworkState = () =>
      setHostInfo(detectLocalHostInfo(generalSettings.deviceName));
    syncNetworkState();
    window.addEventListener('online', syncNetworkState);
    window.addEventListener('offline', syncNetworkState);
    return () => {
      window.removeEventListener('online', syncNetworkState);
      window.removeEventListener('offline', syncNetworkState);
    };
  }, [generalSettings.deviceName]);

  // MAC/IP/broadcast deste PC (Wake-on-LAN) — lido do backend nativo.
  useEffect(() => {
    let cancelled = false;
    void connectService.localPowerInfo().then((info) => {
      if (!cancelled && info) setLocalPowerInfo({...info, ok: info.ok !== false});
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Endereço local (IP + porta TCP) usado no QR Code de pareamento
  useEffect(() => {
    let cancelled = false;
    void connectService.getLocalEndpoint().then((endpoint) => {
      if (!cancelled) setHostEndpoint(endpoint);
    });
    return () => {
      cancelled = true;
    };
  }, [isPairingModalOpen, hostInfo.deviceType]);

  const pushToast = useCallback(
    (
      title: string,
      detail?: string,
      tone: ToastMessage['tone'] = 'accent',
      withChime = false
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), {id, title, detail, tone}]);
      if (withChime) {
        connectService.playSubtleNotificationChime(generalSettings.soundNotifications);
      }
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((toastItem) => toastItem.id !== id));
      }, 3600);
    },
    [generalSettings.soundNotifications]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toastItem) => toastItem.id !== id));
  }, []);

  // Resultados reais dos módulos (ACK, stdout de comandos, estado de mídia)
  useEffect(() => {
    return connectService.subscribe((event) => {
      switch (event.type) {
        case 'modules:updated':
          setEnabledPlugins(event.plugins);
          break;
        case 'command:result': {
          const firstLine = (event.stdout || event.stderr || '').trim().split('\n')[0] ?? '';
          pushToast(
            event.ok ? t.toasts.remoteCommandTitle : t.toasts.remoteCommandFailedTitle,
            firstLine.slice(0, 90) || `exit ${event.code}`,
            event.ok ? 'success' : 'danger'
          );
          break;
        }
        case 'action:ack':
          if (!event.ok) {
            pushToast(
              t.toasts.remoteActionBlockedTitle,
              event.error === 'module_disabled'
                ? t.toasts.remoteActionModuleDisabled
                : event.error,
              'warning'
            );
          }
          break;
        case 'media:state':
          setMedia((prev) => ({...prev, ...event.state}));
          break;
        default:
          break;
      }
    });
  }, [pushToast, t]);

  // Eventos reais da rede local (descoberta, pareamento, transferências, specs)
  useEffect(() => {
    const upsertDevice = (device: Device) =>
      setDevices((prev) => {
        const index = prev.findIndex((item) => item.id === device.id);
        if (index < 0) return [...prev, device];
        const next = [...prev];
        next[index] = device;
        return next;
      });

    return connectService.subscribe((event) => {
      switch (event.type) {
        case 'log:added':
        case 'logs:cleared':
          setNetworkLogs(connectService.getLogs());
          break;
        case 'devices:updated':
          setDevices(event.devices);
          break;
        case 'device:updated':
          upsertDevice(event.device);
          break;
        case 'pairing:incoming':
          upsertDevice(event.device);
          setPairingMode('code');
          setPairingTarget(event.device);
          setIsPairingModalOpen(true);
          pushToast(t.pairing.title, `${event.device.name} · ${event.device.ip}`, 'accent', true);
          break;
        case 'pairing:accepted':
          upsertDevice(event.device);
          setSelectedDeviceId(event.device.id);
          setIsPairingModalOpen(false);
          setPairingTarget(null);
          pushToast(
            fmt(t.toasts.pairedTitle, {name: event.device.name}),
            fmt(t.toasts.pairedDetail, {ip: event.device.ip}),
            'success',
            true
          );
          break;
        case 'pairing:rejected':
          setIsPairingModalOpen(false);
          setPairingTarget(null);
          pushToast(t.toasts.pairRejectedTitle, event.reason ?? event.device.name, 'warning');
          break;
        case 'alarm:started':
          setAlarmTarget(event.device);
          break;
        case 'alarm:stopped':
          setAlarmTarget(null);
          break;
        case 'specs:local_requested':
          setLocalSpecs(event.specs);
          break;
        case 'specs:remote_requested':
          if (event.specs) setRemoteSpecs(event.specs);
          break;
        case 'clipboard:received':
          setClipboardText(event.text);
          pushToast(t.clipboard.title, event.text.slice(0, 90), 'accent', true);
          break;
        case 'notification:received': {
          const now = new Date();
          const time = `${String(now.getHours()).padStart(2, '0')}:${String(
            now.getMinutes()
          ).padStart(2, '0')}`;
          const item: NotificationItem = {
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            app: event.app,
            sender: event.sender,
            message: event.message,
            time,
            notifId: event.notifId,
            packageName: event.packageName,
            actions: event.actions,
            canReply: event.canReply,
          };
          setNotifications((prev) => [item, ...prev].slice(0, 24));
          pushToast(
            `${event.app || t.notifications.title}`,
            `${event.sender ? `${event.sender}: ` : ''}${event.message}`.slice(0, 140),
            'accent',
            true
          );
          break;
        }
        case 'call:received':
          if (event.state === 'ringing') {
            pushToast(t.notifications.title, `${event.number || t.common.unknownTarget}`, 'accent', true);
          }
          break;
        case 'file:progress':
          setTransfers((prev) => {
            const sendingIndex = prev.findIndex(
              (item) =>
                item.name === event.name &&
                item.direction === event.direction &&
                item.status === 'sending'
            );
            if (sendingIndex >= 0) {
              const next = [...prev];
              next[sendingIndex] = {
                ...next[sendingIndex],
                progress: event.progress,
                status: event.progress >= 100 ? 'completed' : 'sending',
              };
              return next;
            }
            if (event.direction === 'received') {
              return [
                {
                  id: `tr-${event.transferId}`,
                  name: event.name,
                  fileType: detectTransferType(event.name),
                  sizeLabel: formatTransferBytes(event.total),
                  direction: 'received',
                  status: 'sending',
                  progress: event.progress,
                  timestamp: t.common.now,
                },
                ...prev,
              ];
            }
            return prev;
          });
          break;
        case 'file:received':
          pushToast(t.fileTransfer.title, event.path, 'success', true);
          break;
        default:
          break;
      }
    });
  }, [fmt, pushToast, t]);

  // Live media progress tick when playing
  useEffect(() => {
    if (!media.isPlaying || media.durationSec <= 0) return;
    const timer = window.setInterval(() => {
      setMedia((prev) => {
        if (!prev.isPlaying || prev.durationSec <= 0) return prev;
        const nextPos = prev.positionSec + 1;
        if (nextPos >= prev.durationSec) {
          return {...prev, positionSec: 0};
        }
        return {...prev, positionSec: nextPos};
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [media.isPlaying, media.durationSec]);

  const selectedDevice: Device | null =
    devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? null;

  const targetLabel = selectedDevice?.name ?? t.common.unknownTarget;

  // Device Specifications (local & connected peer via connectService)
  const [localSpecs, setLocalSpecs] = useState<DeviceSpecs>(() =>
    connectService.getLocalSpecs(hostInfo, t.brand.hostDefaultName)
  );
  const [remoteSpecs, setRemoteSpecs] = useState<DeviceSpecs | null>(() =>
    connectService.requestRemoteSpecs(selectedDevice)
  );

  useEffect(() => {
    setLocalSpecs(connectService.getLocalSpecs(hostInfo, t.brand.hostDefaultName));
  }, [hostInfo, t.brand.hostDefaultName]);

  useEffect(() => {
    setRemoteSpecs(connectService.requestRemoteSpecs(selectedDevice));
  }, [selectedDevice]);

  const handleRefreshSpecs = (scope: 'local' | 'remote') => {
    if (scope === 'local') {
      setLocalSpecs(connectService.getLocalSpecs(hostInfo, t.brand.hostDefaultName));
    } else {
      setRemoteSpecs(connectService.requestRemoteSpecs(selectedDevice));
    }
    const targetName =
      scope === 'local'
        ? hostInfo.customName || t.brand.hostDefaultName
        : selectedDevice?.name ?? t.common.unknownTarget;
    pushToast(
      t.toasts.specsRefreshedTitle,
      fmt(t.toasts.specsRefreshedDetail, {name: targetName}),
      'accent'
    );
  };

  // General & Modules Settings
  const handleOpenSettings = (tab: 'general' | 'modules') => {
    setSettingsModalTab(tab);
    setIsPluginsModalOpen(true);
  };

  const handleUpdateGeneralSettings = (next: GeneralSettings) => {
    setGeneralSettings(next);
    connectService.saveGeneralSettings(next);
    setHostInfo(detectLocalHostInfo(next.deviceName));
    pushToast(t.toasts.settingsSavedTitle, t.toasts.settingsSavedDetail, 'success');
  };

  // LAN Discovery Scan
  const handleScanDevices = () => {
    if (isScanning) return;
    setIsScanning(true);
    connectService.addLog(t.logEvents.scanStarted);
    connectService.scanNetwork(devices, (discovered) => {
      setIsScanning(false);
      if (discovered.length === 0) {
        connectService.addLog(t.logEvents.scanDoneZero);
        pushToast(t.toasts.scanNoneTitle, t.toasts.scanNoneDetail, 'warning');
      } else {
        const reachable = discovered.filter((d) => d.state !== 'offline').length;
        connectService.addLog(fmt(t.logEvents.scanDoneCount, {count: reachable}));
        pushToast(
          t.toasts.scanDoneTitle,
          fmt(t.toasts.scanDoneDetail, {count: reachable}),
          'success',
          true
        );
      }
    });
  };

  // Pairing & QR Code flow
  const handleRequestPairing = (
    device: Device,
    mode: PairingModalMode = 'code'
  ) => {
    connectService.requestPairing(device, mode);
    setPairingMode(mode);
    setPairingTarget(device);
    setIsPairingModalOpen(true);

    if (mode !== 'code') return;

    connectService.addLog(
      fmt(t.logEvents.pairingRequested, {mode, name: device.name, ip: device.ip})
    );
    void connectService.startPairing({deviceId: device.id}).catch((error: Error) => {
      connectService.addLog(`Falha ao iniciar pareamento: ${error.message}`);
      setPairingTarget(null);
      setIsPairingModalOpen(false);
      pushToast(t.pairing.title, error.message, 'warning');
    });
  };

  // QR Code escaneado: conecta e inicia o pareamento direto com o aparelho alvo
  const handleScannedPairing = (payload: ScannedPairPayload) => {
    const scanned: Device = {
      id: payload.deviceId,
      name: payload.deviceName || payload.deviceId,
      os: '',
      deviceType: 'mobile',
      kind: 'phone',
      state: 'available',
      ip: payload.ip,
      battery: null,
      charging: false,
      pairingCode: '',
      fingerprint: '',
    };
    setPairingMode('code');
    setPairingTarget(scanned);
    setIsPairingModalOpen(true);
    connectService.addLog(
      `QR Code lido: ${scanned.name} em ${payload.ip}:${payload.port} — iniciando pareamento`
    );
    void connectService
      .startPairing({
        deviceId: payload.deviceId,
        ip: payload.ip,
        port: payload.port,
        deviceName: payload.deviceName,
        pairToken: payload.pairToken,
      })
      .catch((error: Error) => {
        connectService.addLog(`Falha no pareamento por QR Code: ${error.message}`);
        setPairingTarget(null);
        setIsPairingModalOpen(false);
        pushToast(t.pairing.title, error.message, 'warning');
      });
  };

  const handleOpenDesktopQrPairing = () => {
    const target = devices.find((d) => d.state === 'available') ?? selectedDevice;
    setPairingMode('qr');
    setPairingTarget(target);
    setIsPairingModalOpen(true);
  };

  const handleOpenMobileQrScan = () => {
    const target = devices.find((d) => d.state === 'available') ?? selectedDevice;
    setPairingMode('scan');
    setPairingTarget(target);
    setIsPairingModalOpen(true);
  };

  const handleAcceptPairing = async (device: Device) => {
    try {
      const connected = await connectService.acceptPairing(device);
      connectService.addLog(
        fmt(t.logEvents.pairingAccepted, {name: connected.name, ip: connected.ip})
      );
      setSelectedDeviceId(connected.id);
      setIsPairingModalOpen(false);
      setPairingTarget(null);
    } catch (error) {
      // Mantém o modal aberto para nova tentativa; o motivo também vai para os Logs de Rede.
      connectService.addLog(`Pareamento recusado: ${(error as Error).message}`);
    }
  };

  const handleRejectPairing = (device: Device) => {
    void connectService.rejectPairing(device);
    connectService.addLog(fmt(t.logEvents.pairingRejected, {name: device.name}));
    setIsPairingModalOpen(false);
    setPairingTarget(null);
    pushToast(
      t.toasts.pairRejectedTitle,
      fmt(t.toasts.pairRejectedDetail, {name: device.name}),
      'warning'
    );
  };

  const handleUnpair = async (device: Device) => {
    const unpaired = await connectService.unpairDevice(device);
    connectService.addLog(fmt(t.logEvents.deviceUnpaired, {name: device.name}));
    setDevices((prev) => prev.map((d) => (d.id === unpaired.id ? unpaired : d)));
    pushToast(
      t.toasts.unpairedTitle,
      fmt(t.toasts.unpairedDetail, {name: device.name}),
      'warning'
    );
  };

  // Ping & Find Device
  const handlePing = (device: Device) => {
    connectService.sendPing(device);
    connectService.addLog(fmt(t.logEvents.pingSent, {name: device.name, ip: device.ip}));
    pushToast(
      fmt(t.toasts.pingTitle, {name: device.name}),
      t.toasts.pingDetail,
      'accent',
      true
    );
  };

  const handleFindDevice = (device: Device) => {
    connectService.ringDevice(device);
    connectService.addLog(fmt(t.logEvents.alarmStarted, {name: device.name}));
    setAlarmTarget(device);
  };

  // Plugin toggles
  const handleTogglePlugin = (pluginId: PluginId) => {
    const next = !enabledPlugins[pluginId];
    setEnabledPlugins((prev) => ({...prev, [pluginId]: next}));
    // O gate real fica no backend: pacotes do módulo desativado passam a ser recusados.
    void connectService.setModuleEnabled(pluginId, next);
  };

  const handleEnableAllPlugins = () => {
    setEnabledPlugins({...DEFAULT_ENABLED_PLUGINS});
    (Object.keys(DEFAULT_ENABLED_PLUGINS) as PluginId[]).forEach((pluginId) => {
      void connectService.setModuleEnabled(pluginId, true);
    });
    pushToast(t.toasts.allModulesEnabled, undefined, 'success');
  };

  /* ---- Módulos opcionais da Fase 2 ---- */

  const handleTaskLoad = async (): Promise<ProcessSnapshot | null> => {
    const ack = await connectService.moduleAction(selectedDevice, 'task:list', {}, 20000);
    if (!ack.ok) return null;
    const result = ack.result as ProcessSnapshot | null;
    return result && Array.isArray(result.processes)
      ? {...result, platform: result.platform ?? '', total: result.total ?? result.processes.length}
      : null;
  };

  const handleTaskKill = async (pid: number, force: boolean) => {
    const ack = await connectService.moduleAction(selectedDevice, 'task:kill', {pid, force});
    return {ok: ack.ok, error: ack.error};
  };

  const handleRefreshPowerInfo = async (): Promise<PowerInfo | null> => {
    const ack = await connectService.moduleAction(selectedDevice, 'power:info');
    if (!ack.ok || !ack.result) return null;
    return ack.result as PowerInfo;
  };

  const handleWakePc = async (mac: string, broadcast?: string) => {
    // No Android o Magic Packet sai direto do celular (funciona com o PC desligado).
    const direct = await connectService.wakeOnLan(mac, broadcast);
    if (direct.ok) return {ok: true};
    const ack = await connectService.moduleAction(selectedDevice, 'power:wol', {mac, broadcast});
    return {ok: ack.ok, error: ack.error ?? direct.error};
  };

  const handleSessionAction = async (action: string, minutes?: number) => {
    const ack = await connectService.moduleAction(selectedDevice, 'power:session', {action, minutes});
    return {ok: ack.ok, error: ack.error};
  };

  const handleTorch = async (on: boolean, blink: boolean, durationMs?: number) => {
    const ack = await connectService.moduleAction(selectedDevice, 'finder:torch', {
      on,
      blink,
      durationMs,
    });
    return {ok: ack.ok, error: ack.error};
  };

  const handleFinderAlert = async (message: string, durationMs?: number) => {
    const ack = await connectService.moduleAction(selectedDevice, 'finder:alert', {
      message,
      durationMs,
    });
    return {ok: ack.ok, error: ack.error};
  };

  const handleAudioLoad = async (): Promise<{streams: AudioStreamInfo[]; error?: string}> => {
    const ack = await connectService.moduleAction(selectedDevice, 'audio:mixer');
    const result = ack.result as {streams?: AudioStreamInfo[]} | null;
    return {streams: result && Array.isArray(result.streams) ? result.streams : [], error: ack.ok ? undefined : ack.error};
  };

  const handleAudioSetStream = async (
    index: number,
    changes: {volume?: number; muted?: boolean}
  ) => {
    const ack = await connectService.moduleAction(selectedDevice, 'audio:stream', {index, ...changes});
    return {ok: ack.ok, error: ack.error};
  };

  const handleRichAction = async (
    item: NotificationItem,
    actionIndex: number,
    replyText?: string
  ) => {
    const ack = await connectService.sendRichAction(selectedDevice, {
      notifId: item.notifId ?? '',
      packageName: item.packageName,
      actionIndex,
      replyText,
    });
    if (ack.ok) {
      setNotifications((prev) =>
        prev.map((entry) =>
          entry.id === item.id && replyText ? {...entry, repliedText: replyText} : entry
        )
      );
    }
    return {ok: ack.ok, error: ack.error};
  };

  const handleRichDismiss = async (item: NotificationItem) => {
    const ack = await connectService.sendRichAction(selectedDevice, {
      notifId: item.notifId ?? '',
      packageName: item.packageName,
      actionIndex: -1,
    });
    setNotifications((prev) => prev.filter((entry) => entry.id !== item.id));
    return {ok: ack.ok, error: ack.error};
  };

  // File & URL Transfer
  const handleSendFiles = (
    files: Array<{name: string; sizeLabel: string; fileType: TransferFileType; file?: File}>
  ) => {
    void connectService.sendFiles(selectedDevice, files);
    connectService.addLog(
      fmt(t.logEvents.filesSent, {count: files.length, target: targetLabel})
    );
    const newItems: TransferItem[] = files.map((file, idx) => ({
      id: `tr-${Date.now()}-${idx}`,
      name: file.name,
      fileType: file.fileType,
      sizeLabel: file.sizeLabel,
      direction: 'sent',
      status: 'sending',
      progress: 0,
      timestamp: t.common.now,
      targetPath: '~/Downloads/Pad2PS Connect',
    }));
    setTransfers((prev) => [...newItems, ...prev]);
    const unit = files.length === 1 ? t.toasts.fileSingular : t.toasts.filePlural;
    pushToast(
      fmt(t.toasts.sendingFilesTitle, {count: files.length, unit}),
      fmt(t.toasts.sendingFilesDetail, {target: targetLabel}),
      'accent',
      true
    );
  };

  const handleSendUrl = (rawUrl: string) => {
    const formatted = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
    connectService.sendUrl(selectedDevice, formatted);
    connectService.addLog(
      fmt(t.logEvents.urlSent, {target: targetLabel, url: formatted})
    );
    const item: TransferItem = {
      id: `tr-url-${Date.now()}`,
      name: formatted,
      fileType: 'url',
      sizeLabel: t.fileTransfer.linkUrlSize,
      direction: 'sent',
      status: 'completed',
      progress: 100,
      timestamp: t.common.now,
      targetPath: t.fileTransfer.defaultBrowserPath,
    };
    setTransfers((prev) => [item, ...prev]);
    pushToast(
      fmt(t.toasts.linkSentTitle, {target: targetLabel}),
      fmt(t.toasts.linkSentDetail, {url: formatted}),
      'success',
      true
    );
  };

  const handleOpenFolder = (item: TransferItem) => {
    void connectService.openDownloadsFolder();
    pushToast(
      t.toasts.folderTitle,
      `${item.targetPath ?? '~/Downloads/Pad2PS Connect'} (${item.name})`,
      'accent'
    );
  };

  // Clipboard
  const handleToggleClipboardAutoSync = () => {
    setClipboardAutoSync((prev) => !prev);
  };

  const handleCopyClipboard = async (text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Fallback gracefully inside sandboxed iframes
    }
    pushToast(t.toasts.copiedTitle, text, 'success');
  };

  const handlePushClipboard = (text: string) => {
    connectService.syncClipboard(selectedDevice, text);
    connectService.addLog(fmt(t.logEvents.clipboardSynced, {target: targetLabel}));
    setClipboardText(text);
    pushToast(
      t.toasts.clipboardUpdatedTitle,
      selectedDevice
        ? fmt(t.toasts.clipboardUpdatedDetailPeer, {name: selectedDevice.name})
        : t.toasts.clipboardUpdatedDetailIdle,
      'success'
    );
  };

  // Touchpad / Keyboard
  const handleRemoteAction = (actionLabel: string) => {
    connectService.sendTouchpadAction(selectedDevice, actionLabel);
    pushToast(t.toasts.remoteInputTitle, `${actionLabel} → ${targetLabel}`, 'accent');
  };

  const handleSendRemoteText = (text: string) => {
    connectService.sendRemoteText(selectedDevice, text);
    pushToast(
      t.toasts.remoteTextTitle,
      fmt(t.toasts.remoteTextDetail, {text, target: targetLabel}),
      'success'
    );
  };

  // MPRIS Media Controls
  const handleTogglePlay = () => {
    if (!media.title.trim()) return;
    const nextPlaying = !media.isPlaying;
    connectService.controlMedia(selectedDevice, nextPlaying ? 'play' : 'pause');
    setMedia((prev) => ({...prev, isPlaying: nextPlaying}));
  };

  const handlePrevTrack = () => {
    if (!media.title.trim()) return;
    connectService.controlMedia(selectedDevice, 'prev');
    pushToast(t.toasts.mprisTitle, t.toasts.mprisPrev, 'accent');
  };

  const handleNextTrack = () => {
    if (!media.title.trim()) return;
    connectService.controlMedia(selectedDevice, 'next');
    pushToast(t.toasts.mprisTitle, t.toasts.mprisNext, 'accent');
  };

  const handleSeekMedia = (pos: number) => {
    connectService.controlMedia(selectedDevice, 'seek', pos);
    setMedia((prev) => ({...prev, positionSec: pos}));
  };

  const handleVolumeChange = (volume: number) => {
    connectService.controlMedia(selectedDevice, 'volume', volume);
    setMedia((prev) => ({
      ...prev,
      volume,
      muted: volume === 0,
    }));
  };

  const handleToggleMute = () => {
    connectService.controlMedia(selectedDevice, 'mute');
    setMedia((prev) => ({...prev, muted: !prev.muted}));
  };

  // Notifications & Call Auto-Pause
  const handleTogglePauseMediaOnCall = () => {
    setPauseMediaOnCall((prev) => !prev);
  };

  const handleSimulateCall = () => {
    if (!incomingCallActive) {
      setIncomingCallActive(true);
      if (pauseMediaOnCall && media.isPlaying) {
        wasPlayingBeforeCallRef.current = true;
        setMedia((prev) => ({...prev, isPlaying: false}));
        pushToast(t.toasts.callPausedTitle, t.toasts.callPausedDetail, 'warning', true);
      } else {
        wasPlayingBeforeCallRef.current = false;
        pushToast(t.toasts.callReceivedTitle, t.toasts.callReceivedDetail, 'accent', true);
      }
    } else {
      setIncomingCallActive(false);
      if (pauseMediaOnCall && wasPlayingBeforeCallRef.current) {
        setMedia((prev) => ({...prev, isPlaying: true}));
        wasPlayingBeforeCallRef.current = false;
        pushToast(t.toasts.callEndedTitle, t.toasts.callEndedResumed, 'success');
      } else {
        pushToast(t.toasts.callEndedTitle, undefined, 'accent');
      }
    }
  };

  const handleDismissNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const handleQuickReply = (id: string, replyText: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? {...n, repliedText: replyText} : n))
    );
    pushToast(t.toasts.quickReplyTitle, `"${replyText}"`, 'success', true);
  };

  // SMS Center
  const handleSendSms = (conversationId: string, text: string) => {
    connectService.sendSms(selectedDevice, conversationId, text);
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    setSmsConversations((prev) =>
      prev.map((conv) =>
        conv.id === conversationId
          ? {
              ...conv,
              unread: false,
              messages: [
                ...conv.messages,
                {id: `m-${Date.now()}`, sender: 'me', text, time},
              ],
            }
          : conv
      )
    );
    pushToast(t.toasts.smsSentTitle, text, 'success', true);
  };

  const handleStartNewSms = (recipient: string, text: string): string => {
    connectService.startNewSms(selectedDevice, recipient, text);
    const id = `sms-${Date.now()}`;
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const created: SmsConversation = {
      id,
      contactName: recipient,
      phone: recipient,
      messages: [{id: `m-${Date.now()}`, sender: 'me', text, time}],
    };
    setSmsConversations((prev) => [created, ...prev]);
    pushToast(fmt(t.toasts.smsSentNewTitle, {recipient}), text, 'success', true);
    return id;
  };

  // Context Automation Rules (Persisted via connectService)
  const handleToggleRule = (id: string) => {
    setAutomationRules((prev) =>
      prev.map((rule) => (rule.id === id ? {...rule, enabled: !rule.enabled} : rule))
    );
  };

  const handleAddRule = (
    triggerKey: AutomationTriggerKey,
    actionKey: AutomationActionKey
  ) => {
    const newRule: AutomationRule = {
      id: `rule-${Date.now()}`,
      triggerKey,
      actionKey,
      enabled: true,
      lastTriggeredKey: 'newly_created',
    };
    setAutomationRules((prev) => [newRule, ...prev]);
    pushToast(
      t.toasts.ruleCreatedTitle,
      `${t.automations.whenLabel} ${t.automations.triggers[triggerKey]} → ${t.automations.actions[actionKey]}`,
      'success'
    );
  };

  const handleDeleteRule = (id: string) => {
    setAutomationRules((prev) => prev.filter((r) => r.id !== id));
    pushToast(t.toasts.ruleRemovedTitle, undefined, 'warning');
  };

  const handleTestRule = (rule: AutomationRule) => {
    setAutomationRules((prev) =>
      prev.map((r) => (r.id === rule.id ? {...r, lastTriggeredKey: 'tested_now'} : r))
    );
    const actionLabel =
      t.automations.actions[rule.actionKey as AutomationActionKey] ??
      rule.actionLabel ??
      rule.actionKey;

    if (rule.actionKey === 'pause_media') {
      setMedia((prev) => ({...prev, isPlaying: false}));
      pushToast(t.toasts.ruleExecutedTitle, actionLabel, 'warning', true);
    } else if (rule.actionKey === 'mute_volume') {
      setMedia((prev) => ({...prev, muted: true}));
      pushToast(t.toasts.ruleExecutedTitle, actionLabel, 'warning', true);
    } else if (rule.actionKey === 'desktop_alert') {
      pushToast(
        t.toasts.ruleBatteryTitle,
        fmt(t.toasts.ruleBatteryDetail, {target: targetLabel}),
        'warning',
        true
      );
    } else if (rule.actionKey === 'sync_clipboard') {
      pushToast(
        t.toasts.ruleExecutedTitle,
        clipboardText
          ? fmt(t.toasts.ruleClipboardSynced, {text: clipboardText})
          : t.toasts.ruleClipboardEmpty,
        'success',
        true
      );
    } else {
      pushToast(t.toasts.ruleExecutedTitle, actionLabel, 'success', true);
    }
  };

  // Remote Commands (Persisted via connectService)
  const handleExecuteCommand = (command: RemoteCommand) => {
    connectService.executeRemoteCommand(selectedDevice, command);
    connectService.addLog(fmt(t.logEvents.commandExecuted, {name: command.name}));
    pushToast(
      fmt(t.toasts.commandExecutedTitle, {name: command.name}),
      `$ ${command.command}`,
      command.danger ? 'warning' : 'success',
      true
    );
  };

  const handleAddCommand = (name: string, command: string) => {
    const next: RemoteCommand = {
      id: `cmd-${Date.now()}`,
      name,
      command,
      iconKey: 'terminal',
    };
    setCommands((prev) => [...prev, next]);
    pushToast(
      t.toasts.commandSavedTitle,
      fmt(t.toasts.commandSavedDetail, {name}),
      'success'
    );
  };

  const handleDeleteCommand = (id: string) => {
    setCommands((prev) => prev.filter((c) => c.id !== id));
  };

  // Presentation Slides
  const handleSlideChange = (slideNumber: number) => {
    connectService.sendPresentationSlide(selectedDevice, slideNumber);
    pushToast(t.toasts.slideTitle, fmt(t.toasts.slideDetail, {num: slideNumber}), 'accent');
  };

  // SFTP Remote File Download
  const handleDownloadRemoteFile = (entry: RemoteFsEntry, fullPath: string) => {
    connectService.downloadRemoteFile(selectedDevice, entry, fullPath);
    connectService.addLog(fmt(t.logEvents.sftpDownload, {path: fullPath}));
    const newTransfer: TransferItem = {
      id: `tr-sftp-${Date.now()}`,
      name: entry.name,
      fileType: entry.extension ?? 'pdf',
      sizeLabel: entry.sizeLabel ?? '—',
      direction: 'received',
      status: 'sending',
      progress: 20,
      timestamp: t.common.now,
      targetPath: '~/Downloads/Pad2PS Connect',
    };
    setTransfers((prev) => [newTransfer, ...prev]);
    pushToast(
      t.toasts.sftpDownloadTitle,
      `${fullPath} → ~/Downloads/Pad2PS Connect`,
      'accent',
      true
    );
  };

  return (
    <div
      id="pad2ps-app-shell"
      className="h-screen h-[100dvh] w-full flex flex-col overflow-hidden bg-[#09090B] text-[#FAFAFA]"
    >
      {isMobile ? (
        <MobileLayout
          hostInfo={hostInfo}
          devices={devices}
          selectedDevice={selectedDevice}
          activeTab={mobileTab}
          isScanning={isScanning}
          enabledPlugins={enabledPlugins}
          transfers={transfers}
          clipboardText={clipboardText}
          clipboardAutoSync={clipboardAutoSync}
          media={media}
          notifications={notifications}
          smsConversations={smsConversations}
          automationRules={automationRules}
          pauseMediaOnCall={pauseMediaOnCall}
          incomingCallActive={incomingCallActive}
          commands={commands}
          remoteFiles={remoteFiles}
          localSpecs={localSpecs}
          remoteSpecs={remoteSpecs}
          onChangeTab={setMobileTab}
          onSelectDevice={setSelectedDeviceId}
          onScanDevices={handleScanDevices}
          onRequestPairing={handleRequestPairing}
          onOpenScanQr={handleOpenMobileQrScan}
          onPing={handlePing}
          onFindDevice={handleFindDevice}
          onOpenGeneralSettings={() => handleOpenSettings('general')}
          onOpenPluginSettings={() => handleOpenSettings('modules')}
          onUnpair={handleUnpair}
          onSendFiles={handleSendFiles}
          onSendUrl={handleSendUrl}
          onOpenFolder={handleOpenFolder}
          onToggleClipboardAutoSync={handleToggleClipboardAutoSync}
          onCopyClipboard={handleCopyClipboard}
          onPushClipboard={handlePushClipboard}
          onRemoteAction={handleRemoteAction}
          onSendRemoteText={handleSendRemoteText}
          onTogglePlay={handleTogglePlay}
          onPrevTrack={handlePrevTrack}
          onNextTrack={handleNextTrack}
          onSeekMedia={handleSeekMedia}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onTogglePauseMediaOnCall={handleTogglePauseMediaOnCall}
          onSimulateCall={handleSimulateCall}
          onDismissNotification={handleDismissNotification}
          onQuickReply={handleQuickReply}
          onSendSms={handleSendSms}
          onStartNewSms={handleStartNewSms}
          onToggleRule={handleToggleRule}
          onAddRule={handleAddRule}
          onDeleteRule={handleDeleteRule}
          onTestRule={handleTestRule}
          onExecuteCommand={handleExecuteCommand}
          onAddCommand={handleAddCommand}
          onDeleteCommand={handleDeleteCommand}
          onSlideChange={handleSlideChange}
          onDownloadRemoteFile={handleDownloadRemoteFile}
          onRefreshSpecs={handleRefreshSpecs}
          onNotify={(title, detail, tone) => pushToast(title, detail, tone, true)}
          localPowerInfo={localPowerInfo}
          onLoadProcesses={handleTaskLoad}
          onKillProcess={handleTaskKill}
          onRefreshPowerInfo={handleRefreshPowerInfo}
          onWakePc={handleWakePc}
          onSessionAction={handleSessionAction}
          onTorch={handleTorch}
          onFinderAlert={handleFinderAlert}
          onLoadAudioStreams={handleAudioLoad}
          onSetAudioStream={handleAudioSetStream}
          onRichNotificationAction={handleRichAction}
          onRichNotificationDismiss={handleRichDismiss}
        />
      ) : (
        <DesktopLayout
          hostInfo={hostInfo}
          devices={devices}
          selectedDevice={selectedDevice}
          isScanning={isScanning}
          enabledPlugins={enabledPlugins}
          transfers={transfers}
          clipboardText={clipboardText}
          clipboardAutoSync={clipboardAutoSync}
          media={media}
          notifications={notifications}
          smsConversations={smsConversations}
          automationRules={automationRules}
          pauseMediaOnCall={pauseMediaOnCall}
          incomingCallActive={incomingCallActive}
          commands={commands}
          remoteFiles={remoteFiles}
          localSpecs={localSpecs}
          remoteSpecs={remoteSpecs}
          onSelectDevice={setSelectedDeviceId}
          onScanDevices={handleScanDevices}
          onRequestPairing={handleRequestPairing}
          onOpenQrPairing={handleOpenDesktopQrPairing}
          onPing={handlePing}
          onFindDevice={handleFindDevice}
          onOpenGeneralSettings={() => handleOpenSettings('general')}
          onOpenPluginSettings={() => handleOpenSettings('modules')}
          onUnpair={handleUnpair}
          onSendFiles={handleSendFiles}
          onSendUrl={handleSendUrl}
          onOpenFolder={handleOpenFolder}
          onToggleClipboardAutoSync={handleToggleClipboardAutoSync}
          onCopyClipboard={handleCopyClipboard}
          onPushClipboard={handlePushClipboard}
          onRemoteAction={handleRemoteAction}
          onSendRemoteText={handleSendRemoteText}
          onTogglePlay={handleTogglePlay}
          onPrevTrack={handlePrevTrack}
          onNextTrack={handleNextTrack}
          onSeekMedia={handleSeekMedia}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onTogglePauseMediaOnCall={handleTogglePauseMediaOnCall}
          onSimulateCall={handleSimulateCall}
          onDismissNotification={handleDismissNotification}
          onQuickReply={handleQuickReply}
          onSendSms={handleSendSms}
          onStartNewSms={handleStartNewSms}
          onToggleRule={handleToggleRule}
          onAddRule={handleAddRule}
          onDeleteRule={handleDeleteRule}
          onTestRule={handleTestRule}
          onExecuteCommand={handleExecuteCommand}
          onAddCommand={handleAddCommand}
          onDeleteCommand={handleDeleteCommand}
          onSlideChange={handleSlideChange}
          onDownloadRemoteFile={handleDownloadRemoteFile}
          onRefreshSpecs={handleRefreshSpecs}
          onNotify={(title, detail, tone) => pushToast(title, detail, tone, true)}
          localPowerInfo={localPowerInfo}
          onLoadProcesses={handleTaskLoad}
          onKillProcess={handleTaskKill}
          onRefreshPowerInfo={handleRefreshPowerInfo}
          onWakePc={handleWakePc}
          onSessionAction={handleSessionAction}
          onTorch={handleTorch}
          onFinderAlert={handleFinderAlert}
          onLoadAudioStreams={handleAudioLoad}
          onSetAudioStream={handleAudioSetStream}
          onRichNotificationAction={handleRichAction}
          onRichNotificationDismiss={handleRichDismiss}
        />
      )}

      <PairingModal
        isOpen={isPairingModalOpen}
        device={pairingTarget}
        hostInfo={hostInfo}
        hostEndpoint={hostEndpoint}
        initialMode={pairingMode}
        canScanQr={isMobile}
        onAccept={handleAcceptPairing}
        onReject={handleRejectPairing}
        onScanned={handleScannedPairing}
        onClose={() => {
          setIsPairingModalOpen(false);
          setPairingTarget(null);
        }}
      />

      <FindDeviceModal
        device={alarmTarget}
        onStop={() => {
          connectService.stopRinging();
          connectService.addLog(t.logEvents.alarmStopped);
          setAlarmTarget(null);
          pushToast(t.toasts.alarmStoppedTitle, t.toasts.alarmStoppedDetail, 'accent');
        }}
      />

      <PluginSettingsModal
        isOpen={isPluginsModalOpen}
        initialTab={settingsModalTab}
        generalSettings={generalSettings}
        onUpdateGeneralSettings={handleUpdateGeneralSettings}
        enabledPlugins={enabledPlugins}
        activeTheme={activeTheme}
        onThemeChange={setThemeId}
        onTogglePlugin={handleTogglePlugin}
        onEnableAll={handleEnableAllPlugins}
        networkLogs={networkLogs}
        onCopyLogs={async () => {
          const formatted = networkLogs
            .map((entry) => `[${entry.timestamp}] ${entry.message}`)
            .join('\n');
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(formatted);
            }
          } catch {
            // Fallback gracefully inside restricted iframes
          }
          pushToast(
            t.toasts.logsCopiedTitle,
            fmt(t.toasts.logsCopiedDetail, {count: networkLogs.length}),
            'success'
          );
        }}
        onClearLogs={() => {
          connectService.clearLogs();
          pushToast(t.toasts.logsClearedTitle, undefined, 'accent');
        }}
        onClose={() => setIsPluginsModalOpen(false)}
      />

      <OnboardingModal
        isOpen={isOnboardingOpen}
        initialDeviceName={generalSettings.deviceName}
        onComplete={(deviceName) => {
          const nextSettings = {...generalSettings, deviceName};
          setGeneralSettings(nextSettings);
          connectService.saveGeneralSettings(nextSettings);
          connectService.markOnboardingCompleted();
          setHostInfo(detectLocalHostInfo(deviceName));
          setIsOnboardingOpen(false);
          pushToast(
            t.toasts.onboardingSavedTitle,
            t.toasts.onboardingSavedDetail,
            'success',
            true
          );
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
