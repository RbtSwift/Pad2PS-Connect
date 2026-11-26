/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {FindDeviceModal} from './components/FindDeviceModal';
import {PairingModal, type PairingModalMode} from './components/PairingModal';
import {PluginSettingsModal} from './components/PluginSettingsModal';
import {ToastStack} from './components/ToastStack';
import {
  applyNeonThemeToDocument,
  DEFAULT_THEME_ID,
  getThemeById,
} from './data/themes';
import {DesktopLayout} from './layouts/DesktopLayout';
import {MobileLayout} from './layouts/MobileLayout';
import {
  DEFAULT_ENABLED_PLUGINS,
  INITIAL_AUTOMATION_RULES,
  INITIAL_CLIPBOARD_TEXT,
  INITIAL_COMMANDS,
  INITIAL_DEVICES,
  INITIAL_MEDIA_STATE,
  INITIAL_NOTIFICATIONS,
  INITIAL_REMOTE_FILES,
  INITIAL_SMS_CONVERSATIONS,
  INITIAL_TRANSFERS,
  detectLocalHostInfo,
  generateSessionPairingCode,
  type AutomationRule,
  type Device,
  type HostMachineInfo,
  type MediaTrackState,
  type MobileTab,
  type NotificationItem,
  type PluginId,
  type RemoteCommand,
  type RemoteFsEntry,
  type SmsConversation,
  type ToastMessage,
  type TransferFileType,
  type TransferItem,
} from './types/connect';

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
  const isMobile = useIsMobileViewport();
  const [mobileTab, setMobileTab] = useState<MobileTab>('home');
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);

  // Dynamic Host Identity & Ephemeral Session Code
  const [hostInfo, setHostInfo] = useState<HostMachineInfo>(() => detectLocalHostInfo());
  const sessionCode = useMemo(() => generateSessionPairingCode(), []);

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

  // Modules & Feature State (Zero-Data Initial State)
  const [enabledPlugins, setEnabledPlugins] =
    useState<Record<PluginId, boolean>>(DEFAULT_ENABLED_PLUGINS);
  const [transfers, setTransfers] = useState<TransferItem[]>(INITIAL_TRANSFERS);
  const [clipboardText, setClipboardText] = useState(INITIAL_CLIPBOARD_TEXT);
  const [clipboardAutoSync, setClipboardAutoSync] = useState(true);

  const [media, setMedia] = useState<MediaTrackState>(INITIAL_MEDIA_STATE);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [smsConversations, setSmsConversations] = useState<SmsConversation[]>(
    INITIAL_SMS_CONVERSATIONS
  );
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>(
    INITIAL_AUTOMATION_RULES
  );
  const [pauseMediaOnCall, setPauseMediaOnCall] = useState(true);
  const [incomingCallActive, setIncomingCallActive] = useState(false);
  const wasPlayingBeforeCallRef = useRef(false);

  const [commands, setCommands] = useState<RemoteCommand[]>(INITIAL_COMMANDS);
  const [remoteFiles] = useState<RemoteFsEntry[]>(INITIAL_REMOTE_FILES);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const activeTheme = getThemeById(themeId);

  useEffect(() => {
    applyNeonThemeToDocument(activeTheme);
  }, [activeTheme]);

  // Keep network online/offline status synchronized with browser navigator.onLine
  useEffect(() => {
    const syncNetworkState = () => setHostInfo(detectLocalHostInfo());
    window.addEventListener('online', syncNetworkState);
    window.addEventListener('offline', syncNetworkState);
    return () => {
      window.removeEventListener('online', syncNetworkState);
      window.removeEventListener('offline', syncNetworkState);
    };
  }, []);

  const pushToast = useCallback(
    (title: string, detail?: string, tone: ToastMessage['tone'] = 'accent') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), {id, title, detail, tone}]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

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

  // Animate any active file transfers from 0 -> 100%
  useEffect(() => {
    const hasSending = transfers.some((t) => t.status === 'sending');
    if (!hasSending) return;

    const timer = window.setInterval(() => {
      setTransfers((prev) =>
        prev.map((item) => {
          if (item.status !== 'sending') return item;
          const nextProgress = Math.min(100, item.progress + 18);
          if (nextProgress >= 100) {
            return {...item, progress: 100, status: 'completed'};
          }
          return {...item, progress: nextProgress};
        })
      );
    }, 240);

    return () => window.clearInterval(timer);
  }, [transfers]);

  const selectedDevice: Device | null =
    devices.find((d) => d.id === selectedDeviceId) ?? devices[0] ?? null;

  const targetLabel = selectedDevice?.name ?? 'Dispositivo na rede local';

  // LAN Discovery Scan
  const handleScanDevices = () => {
    if (isScanning) return;
    setIsScanning(true);
    window.setTimeout(() => {
      setIsScanning(false);
      if (devices.length === 0) {
        pushToast(
          'Nenhum dispositivo encontrado na rede local',
          'Certifique-se de que ambos estão conectados no mesmo Wi-Fi.',
          'warning'
        );
      } else {
        pushToast(
          'Varredura LAN concluída',
          `${devices.filter((d) => d.state !== 'offline').length} dispositivos alcançáveis na rede Wi-Fi.`,
          'success'
        );
      }
    }, 1300);
  };

  // Pairing & QR Code flow
  const handleRequestPairing = (
    device: Device,
    mode: PairingModalMode = 'code'
  ) => {
    setPairingMode(mode);
    setPairingTarget(device);
    setIsPairingModalOpen(true);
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

  const handleAcceptPairing = (device: Device) => {
    setDevices((prev) =>
      prev.map((d) =>
        d.id === device.id
          ? {
              ...d,
              state: 'connected',
            }
          : d
      )
    );
    setSelectedDeviceId(device.id);
    setIsPairingModalOpen(false);
    setPairingTarget(null);
    pushToast(
      `Pareado com ${device.name}`,
      `Chave criptográfica confirmada (${device.ip}).`,
      'success'
    );
  };

  const handleRejectPairing = (device: Device) => {
    setIsPairingModalOpen(false);
    setPairingTarget(null);
    pushToast('Pareamento recusado', `Solicitação de ${device.name} cancelada.`, 'warning');
  };

  const handleUnpair = (device: Device) => {
    setDevices((prev) =>
      prev.map((d) =>
        d.id === device.id
          ? {
              ...d,
              state: 'available',
            }
          : d
      )
    );
    pushToast(
      'Dispositivo despareado',
      `${device.name} foi removido da lista de confiança.`,
      'warning'
    );
  };

  // Ping & Find Device
  const handlePing = (device: Device) => {
    pushToast(
      `Ping enviado para ${device.name}`,
      'Aguardando resposta na rede local.',
      'accent'
    );
  };

  const handleFindDevice = (device: Device) => {
    setAlarmTarget(device);
  };

  // Plugin toggles
  const handleTogglePlugin = (pluginId: PluginId) => {
    setEnabledPlugins((prev) => ({
      ...prev,
      [pluginId]: !prev[pluginId],
    }));
  };

  const handleEnableAllPlugins = () => {
    setEnabledPlugins({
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
    });
    pushToast('Todos os módulos ativados', undefined, 'success');
  };

  // File & URL Transfer
  const handleSendFiles = (
    files: Array<{name: string; sizeLabel: string; fileType: TransferFileType}>
  ) => {
    const newItems: TransferItem[] = files.map((file, idx) => ({
      id: `tr-${Date.now()}-${idx}`,
      name: file.name,
      fileType: file.fileType,
      sizeLabel: file.sizeLabel,
      direction: 'sent',
      status: 'sending',
      progress: 16,
      timestamp: 'Agora mesmo',
      targetPath: '~/Downloads/Pad2PS Connect',
    }));
    setTransfers((prev) => [...newItems, ...prev]);
    pushToast(
      `Enviando ${files.length} ${files.length === 1 ? 'arquivo' : 'arquivos'}`,
      `Destino: ${targetLabel}`,
      'accent'
    );
  };

  const handleSendUrl = (rawUrl: string) => {
    const formatted = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
    const item: TransferItem = {
      id: `tr-url-${Date.now()}`,
      name: formatted,
      fileType: 'url',
      sizeLabel: 'Link URL',
      direction: 'sent',
      status: 'completed',
      progress: 100,
      timestamp: 'Agora mesmo',
      targetPath: 'Navegador padrão',
    };
    setTransfers((prev) => [item, ...prev]);
    pushToast(
      `Link enviado para ${targetLabel}`,
      `Abrindo ${formatted} no navegador remoto.`,
      'success'
    );
  };

  const handleOpenFolder = (item: TransferItem) => {
    pushToast(
      'Pasta de destino',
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
    pushToast('Copiado para a área de transferência', text, 'success');
  };

  const handlePushClipboard = (text: string) => {
    setClipboardText(text);
    pushToast(
      'Área de transferência atualizada',
      selectedDevice
        ? `Sincronizado com ${selectedDevice.name}.`
        : 'Pronto para sincronizar na rede local.',
      'success'
    );
  };

  // Touchpad / Keyboard
  const handleRemoteAction = (actionLabel: string) => {
    pushToast('Entrada remota', `${actionLabel} → ${targetLabel}`, 'accent');
  };

  const handleSendRemoteText = (text: string) => {
    pushToast('Texto digitado remotamente', `"${text}" enviado para ${targetLabel}`, 'success');
  };

  // MPRIS Media Controls (standby unless active track exists)
  const handleTogglePlay = () => {
    if (!media.title.trim()) return;
    setMedia((prev) => ({...prev, isPlaying: !prev.isPlaying}));
  };

  const handlePrevTrack = () => {
    if (!media.title.trim()) return;
    pushToast('Controle MPRIS', 'Solicitação de faixa anterior enviada.', 'accent');
  };

  const handleNextTrack = () => {
    if (!media.title.trim()) return;
    pushToast('Controle MPRIS', 'Solicitação de próxima faixa enviada.', 'accent');
  };

  const handleVolumeChange = (volume: number) => {
    setMedia((prev) => ({
      ...prev,
      volume,
      muted: volume === 0,
    }));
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
        pushToast(
          'Ligação recebida · Mídia pausada',
          'Reprodução MPRIS pausada automaticamente durante a chamada.',
          'warning'
        );
      } else {
        wasPlayingBeforeCallRef.current = false;
        pushToast('Chamada recebida', 'Simulação local de chamada ativa.', 'accent');
      }
    } else {
      setIncomingCallActive(false);
      if (pauseMediaOnCall && wasPlayingBeforeCallRef.current) {
        setMedia((prev) => ({...prev, isPlaying: true}));
        wasPlayingBeforeCallRef.current = false;
        pushToast('Chamada encerrada', 'Mídia retomada automaticamente.', 'success');
      } else {
        pushToast('Chamada encerrada', undefined, 'accent');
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
    pushToast('Resposta rápida enviada', `"${replyText}"`, 'success');
  };

  // SMS Center
  const handleSendSms = (conversationId: string, text: string) => {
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
    pushToast('SMS enviado', text, 'success');
  };

  const handleStartNewSms = (recipient: string, text: string): string => {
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
    pushToast(`SMS enviado para ${recipient}`, text, 'success');
    return id;
  };

  // Context Automation Rules
  const handleToggleRule = (id: string) => {
    setAutomationRules((prev) =>
      prev.map((rule) => (rule.id === id ? {...rule, enabled: !rule.enabled} : rule))
    );
  };

  const handleAddRule = (
    triggerKey: string,
    triggerLabel: string,
    actionKey: string,
    actionLabel: string
  ) => {
    const newRule: AutomationRule = {
      id: `rule-${Date.now()}`,
      triggerKey,
      triggerLabel,
      actionKey,
      actionLabel,
      enabled: true,
      lastTriggered: 'Recém criada',
    };
    setAutomationRules((prev) => [newRule, ...prev]);
    pushToast('Regra de automação criada', `Quando ${triggerLabel} → ${actionLabel}`, 'success');
  };

  const handleDeleteRule = (id: string) => {
    setAutomationRules((prev) => prev.filter((r) => r.id !== id));
    pushToast('Regra removida', undefined, 'warning');
  };

  const handleTestRule = (rule: AutomationRule) => {
    setAutomationRules((prev) =>
      prev.map((r) => (r.id === rule.id ? {...r, lastTriggered: 'Testada agora mesmo'} : r))
    );
    if (rule.actionKey === 'pause_media') {
      setMedia((prev) => ({...prev, isPlaying: false}));
      pushToast('Regra executada', rule.actionLabel, 'warning');
    } else if (rule.actionKey === 'mute_volume') {
      setMedia((prev) => ({...prev, muted: true}));
      pushToast('Regra executada', rule.actionLabel, 'warning');
    } else if (rule.actionKey === 'desktop_alert') {
      pushToast('Alerta de automação', `${targetLabel}: bateria abaixo de 15%.`, 'warning');
    } else if (rule.actionKey === 'sync_clipboard') {
      pushToast(
        'Regra executada',
        clipboardText ? `Área de transferência sincronizada: ${clipboardText}` : 'Área de transferência vazia.',
        'success'
      );
    } else {
      pushToast('Regra executada', rule.actionLabel, 'success');
    }
  };

  // Remote Commands
  const handleExecuteCommand = (command: RemoteCommand) => {
    pushToast(
      `Comando executado: ${command.name}`,
      `$ ${command.command}`,
      command.danger ? 'warning' : 'success'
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
    pushToast('Comando salvo', `${name} adicionado à grade rápida.`, 'success');
  };

  // Presentation Slides
  const handleSlideChange = (slideNumber: number) => {
    pushToast('Controle de Apresentação', `Slide ${slideNumber}.`, 'accent');
  };

  // SFTP Remote File Download
  const handleDownloadRemoteFile = (entry: RemoteFsEntry, fullPath: string) => {
    const newTransfer: TransferItem = {
      id: `tr-sftp-${Date.now()}`,
      name: entry.name,
      fileType: entry.extension ?? 'pdf',
      sizeLabel: entry.sizeLabel ?? '—',
      direction: 'received',
      status: 'sending',
      progress: 20,
      timestamp: 'Agora mesmo',
      targetPath: '~/Downloads/Pad2PS Connect',
    };
    setTransfers((prev) => [newTransfer, ...prev]);
    pushToast(
      'Baixando via SFTP',
      `${fullPath} → ~/Downloads/Pad2PS Connect`,
      'accent'
    );
  };

  return (
    <div className="h-screen h-[100dvh] w-full flex flex-col overflow-hidden bg-[#09090B] text-[#FAFAFA]">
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
          onChangeTab={setMobileTab}
          onSelectDevice={setSelectedDeviceId}
          onScanDevices={handleScanDevices}
          onRequestPairing={handleRequestPairing}
          onOpenScanQr={handleOpenMobileQrScan}
          onPing={handlePing}
          onFindDevice={handleFindDevice}
          onOpenPluginSettings={() => setIsPluginsModalOpen(true)}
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
          onSeekMedia={(pos) => setMedia((prev) => ({...prev, positionSec: pos}))}
          onVolumeChange={handleVolumeChange}
          onToggleMute={() => setMedia((prev) => ({...prev, muted: !prev.muted}))}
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
          onSlideChange={handleSlideChange}
          onDownloadRemoteFile={handleDownloadRemoteFile}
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
          onSelectDevice={setSelectedDeviceId}
          onScanDevices={handleScanDevices}
          onRequestPairing={handleRequestPairing}
          onOpenQrPairing={handleOpenDesktopQrPairing}
          onPing={handlePing}
          onFindDevice={handleFindDevice}
          onOpenPluginSettings={() => setIsPluginsModalOpen(true)}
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
          onSeekMedia={(pos) => setMedia((prev) => ({...prev, positionSec: pos}))}
          onVolumeChange={handleVolumeChange}
          onToggleMute={() => setMedia((prev) => ({...prev, muted: !prev.muted}))}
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
          onSlideChange={handleSlideChange}
          onDownloadRemoteFile={handleDownloadRemoteFile}
        />
      )}

      <PairingModal
        isOpen={isPairingModalOpen}
        device={pairingTarget}
        hostInfo={hostInfo}
        sessionCode={sessionCode}
        initialMode={pairingMode}
        canScanQr={isMobile}
        onAccept={handleAcceptPairing}
        onReject={handleRejectPairing}
        onClose={() => {
          setIsPairingModalOpen(false);
          setPairingTarget(null);
        }}
      />

      <FindDeviceModal
        device={alarmTarget}
        onStop={() => {
          setAlarmTarget(null);
          pushToast('Alarme silenciado', 'Sinal sonoro interrompido.', 'accent');
        }}
      />

      <PluginSettingsModal
        isOpen={isPluginsModalOpen}
        enabledPlugins={enabledPlugins}
        activeTheme={activeTheme}
        onThemeChange={setThemeId}
        onTogglePlugin={handleTogglePlugin}
        onEnableAll={handleEnableAllPlugins}
        onClose={() => setIsPluginsModalOpen(false)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
