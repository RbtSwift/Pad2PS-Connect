import {QrCode, ShieldAlert, SlidersHorizontal, Smartphone, WifiOff} from 'lucide-react';
import {useState} from 'react';
import {AppAudioMixerModule} from '../components/AppAudioMixerModule';
import {AutomationsModule} from '../components/AutomationsModule';
import {ClipboardModule} from '../components/ClipboardModule';
import {DeviceFinderModule} from '../components/DeviceFinderModule';
import {DeviceHeader} from '../components/DeviceHeader';
import {DeviceSpecsModule} from '../components/DeviceSpecsModule';
import {FileBrowserModule} from '../components/FileBrowserModule';
import {FileTransferModule} from '../components/FileTransferModule';
import {MediaControlModule} from '../components/MediaControlModule';
import {NotificationsModule} from '../components/NotificationsModule';
import {PowerSessionModule} from '../components/PowerSessionModule';
import {PresentationModule} from '../components/PresentationModule';
import {RemoteCommandsModule} from '../components/RemoteCommandsModule';
import {RichNotificationsModule} from '../components/RichNotificationsModule';
import {RemoteCameraMicModule} from '../components/RemoteCameraMicModule';
import {RemoteFileBrowserModule} from '../components/RemoteFileBrowserModule';
import {ScreenMirrorModule} from '../components/ScreenMirrorModule';
import {WirelessAudioSinkModule} from '../components/WirelessAudioSinkModule';
import {Sidebar} from '../components/Sidebar';
import {SmsMessagesModule} from '../components/SmsMessagesModule';
import {TaskManagerModule} from '../components/TaskManagerModule';
import {TouchpadModule} from '../components/TouchpadModule';
import {useI18n} from '../i18n';
import type {
  AudioStreamInfo,
  AutomationActionKey,
  AutomationRule,
  AutomationTriggerKey,
  Device,
  DeviceSpecs,
  HostMachineInfo,
  PowerInfo,
  ProcessSnapshot,
  MediaTrackState,
  NotificationItem,
  PluginId,
  RemoteCommand,
  RemoteFsEntry,
  SmsConversation,
  ToastMessage,
  TransferFileType,
  TransferItem,
} from '../types/connect';

type DesktopCategoryFilter =
  | 'all'
  | 'transferencia'
  | 'controle'
  | 'sistema'
  | 'automacoes';

interface DesktopLayoutProps {
  hostInfo: HostMachineInfo;
  devices: Device[];
  selectedDevice: Device | null;
  isScanning: boolean;
  enabledPlugins: Record<PluginId, boolean>;
  transfers: TransferItem[];
  clipboardText: string;
  clipboardAutoSync: boolean;
  media: MediaTrackState;
  notifications: NotificationItem[];
  smsConversations: SmsConversation[];
  automationRules: AutomationRule[];
  pauseMediaOnCall: boolean;
  incomingCallActive: boolean;
  commands: RemoteCommand[];
  remoteFiles: RemoteFsEntry[];
  localSpecs: DeviceSpecs;
  remoteSpecs: DeviceSpecs | null;
  onSelectDevice: (id: string) => void;
  onScanDevices: () => void;
  onRequestPairing: (device: Device, mode?: 'code' | 'qr') => void;
  onOpenQrPairing: () => void;
  onPing: (device: Device) => void;
  onFindDevice: (device: Device) => void;
  onOpenGeneralSettings: () => void;
  onOpenPluginSettings: () => void;
  onUnpair: (device: Device) => void;
  onSendFiles: (
    files: Array<{name: string; sizeLabel: string; fileType: TransferFileType; file?: File}>
  ) => void;
  onSendUrl: (url: string) => void;
  onOpenFolder: (item: TransferItem) => void;
  onToggleClipboardAutoSync: () => void;
  onCopyClipboard: (text: string) => void;
  onPushClipboard: (text: string) => void;
  onRemoteAction: (label: string) => void;
  onSendRemoteText: (text: string) => void;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeekMedia: (pos: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onTogglePauseMediaOnCall: () => void;
  onSimulateCall: () => void;
  onDismissNotification: (id: string) => void;
  onQuickReply: (id: string, reply: string) => void;
  onSendSms: (conversationId: string, text: string) => void;
  onStartNewSms: (recipient: string, text: string) => string;
  onToggleRule: (id: string) => void;
  onAddRule: (triggerKey: AutomationTriggerKey, actionKey: AutomationActionKey) => void;
  onDeleteRule: (id: string) => void;
  onTestRule: (rule: AutomationRule) => void;
  onExecuteCommand: (cmd: RemoteCommand) => void;
  onAddCommand: (name: string, command: string) => void;
  onDeleteCommand: (id: string) => void;
  onSlideChange: (slide: number) => void;
  onDownloadRemoteFile: (entry: RemoteFsEntry, fullPath: string) => void;
  onRefreshSpecs: (scope: 'local' | 'remote') => void;
  onNotify: (title: string, detail?: string, tone?: ToastMessage['tone']) => void;
  localPowerInfo: PowerInfo | null;
  onLoadProcesses: () => Promise<ProcessSnapshot | null>;
  onKillProcess: (pid: number, force: boolean) => Promise<{ok: boolean; error?: string}>;
  onRefreshPowerInfo: () => Promise<PowerInfo | null>;
  onWakePc: (mac: string, broadcast?: string) => Promise<{ok: boolean; error?: string}>;
  onSessionAction: (action: string, minutes?: number) => Promise<{ok: boolean; error?: string}>;
  onTorch: (
    on: boolean,
    blink: boolean,
    durationMs?: number
  ) => Promise<{ok: boolean; error?: string}>;
  onFinderAlert: (message: string, durationMs?: number) => Promise<{ok: boolean; error?: string}>;
  onLoadAudioStreams: () => Promise<{streams: AudioStreamInfo[]; error?: string}>;
  onSetAudioStream: (
    index: number,
    changes: {volume?: number; muted?: boolean}
  ) => Promise<{ok: boolean; error?: string}>;
  onRichNotificationAction: (
    item: NotificationItem,
    actionIndex: number,
    replyText?: string
  ) => Promise<{ok: boolean; error?: string}>;
  onRichNotificationDismiss: (item: NotificationItem) => Promise<{ok: boolean; error?: string}>;
}

export function DesktopLayout({
  hostInfo,
  devices,
  selectedDevice,
  isScanning,
  enabledPlugins,
  transfers,
  clipboardText,
  clipboardAutoSync,
  media,
  notifications,
  smsConversations,
  automationRules,
  pauseMediaOnCall,
  incomingCallActive,
  commands,
  remoteFiles,
  localSpecs,
  remoteSpecs,
  onSelectDevice,
  onScanDevices,
  onRequestPairing,
  onOpenQrPairing,
  onPing,
  onFindDevice,
  onOpenGeneralSettings,
  onOpenPluginSettings,
  onUnpair,
  onSendFiles,
  onSendUrl,
  onOpenFolder,
  onToggleClipboardAutoSync,
  onCopyClipboard,
  onPushClipboard,
  onRemoteAction,
  onSendRemoteText,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onSeekMedia,
  onVolumeChange,
  onToggleMute,
  onTogglePauseMediaOnCall,
  onSimulateCall,
  onDismissNotification,
  onQuickReply,
  onSendSms,
  onStartNewSms,
  onToggleRule,
  onAddRule,
  onDeleteRule,
  onTestRule,
  onExecuteCommand,
  onAddCommand,
  onDeleteCommand,
  onSlideChange,
  onDownloadRemoteFile,
  onRefreshSpecs,
  onNotify,
  localPowerInfo,
  onLoadProcesses,
  onKillProcess,
  onRefreshPowerInfo,
  onWakePc,
  onSessionAction,
  onTorch,
  onFinderAlert,
  onLoadAudioStreams,
  onSetAudioStream,
  onRichNotificationAction,
  onRichNotificationDismiss,
}: DesktopLayoutProps) {
  const {t, fmt} = useI18n();
  const [categoryFilter, setCategoryFilter] = useState<DesktopCategoryFilter>('all');

  const isRemoteMobile = selectedDevice?.deviceType === 'mobile';
  const activePluginsCount = Object.values(enabledPlugins).filter(Boolean).length;
  const totalPluginsCount = Object.keys(enabledPlugins).length;

  const showModule = (
    id: PluginId,
    category: 'transferencia' | 'controle' | 'sistema' | 'automacoes'
  ) => {
    if (!enabledPlugins[id]) return false;
    // Oculta módulos exclusivos de computador quando o par conectado for outro celular
    if (
      isRemoteMobile &&
      (id === 'touchpad' ||
        id === 'remoteCommands' ||
        id === 'taskManager' ||
        id === 'powerSession' ||
        id === 'appAudioMixer')
    ) {
      return false;
    }
    return categoryFilter === 'all' || categoryFilter === category;
  };

  const hasVisibleModules =
    showModule('fileTransfer', 'transferencia') ||
    showModule('clipboard', 'transferencia') ||
    showModule('fileBrowser', 'transferencia') ||
    showModule('touchpad', 'controle') ||
    showModule('mediaControl', 'controle') ||
    showModule('presentation', 'controle') ||
    showModule('notifications', 'sistema') ||
    showModule('sms', 'sistema') ||
    showModule('remoteCommands', 'sistema') ||
    showModule('deviceSpecs', 'sistema') ||
    showModule('automations', 'automacoes') ||
    showModule('taskManager', 'sistema') ||
    showModule('powerSession', 'sistema') ||
    showModule('deviceFinder', 'controle') ||
    showModule('appAudioMixer', 'controle') ||
    showModule('richNotifications', 'sistema') ||
    showModule('remoteFileBrowser', 'transferencia') ||
    showModule('wirelessAudioSink', 'controle') ||
    showModule('remoteCameraMic', 'controle') ||
    showModule('screenMirror', 'controle');

  const isConnected = selectedDevice?.state === 'connected';
  const showWorkspaceModules = selectedDevice === null || isConnected;
  const deviceName = selectedDevice?.name ?? null;

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden cyber-grid-bg">
      <Sidebar
        hostInfo={hostInfo}
        devices={devices}
        selectedDeviceId={selectedDevice?.id ?? null}
        isScanning={isScanning}
        onSelectDevice={onSelectDevice}
        onScanDevices={onScanDevices}
        onRequestPairing={(dev) => onRequestPairing(dev, 'code')}
        onOpenQrPairing={onOpenQrPairing}
        onOpenGeneralSettings={onOpenGeneralSettings}
      />

      <main className="flex-1 min-w-0 h-full overflow-y-auto p-5 lg:p-6 space-y-5">
        <DeviceHeader
          device={selectedDevice}
          isScanning={isScanning}
          activePluginsCount={activePluginsCount}
          totalPluginsCount={totalPluginsCount}
          onScanDevices={onScanDevices}
          onOpenQrPairing={onOpenQrPairing}
          onPing={onPing}
          onFindDevice={onFindDevice}
          onOpenPluginSettings={onOpenPluginSettings}
          onUnpair={onUnpair}
        />

        {showWorkspaceModules ? (
          <>
            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label={t.desktop.filterAria}
                className="inline-flex flex-wrap items-center rounded-xl bg-[#121216] border border-zinc-800/90 p-1 gap-1"
              >
                {[
                  {id: 'all', label: t.desktop.categoryAll},
                  {id: 'transferencia', label: t.desktop.categoryTransfer},
                  {id: 'controle', label: t.desktop.categoryControl},
                  {id: 'sistema', label: t.desktop.categorySystem},
                  {id: 'automacoes', label: t.desktop.categoryAutomations},
                ].map((tab) => {
                  const active = categoryFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCategoryFilter(tab.id as DesktopCategoryFilter)}
                      className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'text-white bg-[#1D1D26]'
                          : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                      }`}
                      style={
                        active
                          ? {border: '1px solid rgba(var(--accent-rgb), 0.45)'}
                          : undefined
                      }
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {isRemoteMobile && (
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#14141C] border text-[#D4D4D8]"
                    style={{borderColor: 'rgba(var(--accent-rgb), 0.35)'}}
                  >
                    <Smartphone className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
                    <span>{t.desktop.mobilePeerBadge}</span>
                  </span>
                )}
                <p className="text-xs text-[#71717A] tabular-nums">
                  {isConnected ? t.desktop.sessionEncrypted : t.desktop.sessionStandby}
                </p>
              </div>
            </div>

            {!hasVisibleModules ? (
              <div className="accent-panel rounded-2xl p-10 text-center space-y-3">
                <SlidersHorizontal className="w-8 h-8 mx-auto text-[#71717A]" />
                <h3 className="font-display font-bold text-base text-[#FAFAFA]">
                  {t.desktop.noModulesTitle}
                </h3>
                <p className="text-xs text-[#A1A1AA] max-w-md mx-auto">
                  {t.desktop.noModulesDesc}
                </p>
                <button
                  type="button"
                  onClick={onOpenPluginSettings}
                  className="h-10 px-4 rounded-xl text-xs font-semibold text-white cursor-pointer"
                  style={{backgroundColor: 'var(--accent-color)'}}
                >
                  {t.desktop.openModuleSettings}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
                {showModule('fileTransfer', 'transferencia') && (
                  <FileTransferModule
                    deviceName={deviceName}
                    transfers={transfers}
                    onSendFiles={onSendFiles}
                    onSendUrl={onSendUrl}
                    onOpenFolder={onOpenFolder}
                  />
                )}

                {showModule('clipboard', 'transferencia') && (
                  <ClipboardModule
                    deviceName={deviceName}
                    clipboardText={clipboardText}
                    autoSync={clipboardAutoSync}
                    onToggleAutoSync={onToggleClipboardAutoSync}
                    onCopyText={onCopyClipboard}
                    onPushClipboard={onPushClipboard}
                  />
                )}

                {showModule('mediaControl', 'controle') && (
                  <MediaControlModule
                    media={media}
                    onTogglePlay={onTogglePlay}
                    onPrevTrack={onPrevTrack}
                    onNextTrack={onNextTrack}
                    onSeek={onSeekMedia}
                    onVolumeChange={onVolumeChange}
                    onToggleMute={onToggleMute}
                  />
                )}

                {showModule('notifications', 'sistema') && (
                  <NotificationsModule
                    notifications={notifications}
                    pauseMediaOnCall={pauseMediaOnCall}
                    incomingCallActive={incomingCallActive}
                    onTogglePauseMediaOnCall={onTogglePauseMediaOnCall}
                    onSimulateCall={onSimulateCall}
                    onDismissNotification={onDismissNotification}
                    onQuickReply={onQuickReply}
                  />
                )}

                {showModule('sms', 'sistema') && (
                  <SmsMessagesModule
                    deviceName={deviceName}
                    conversations={smsConversations}
                    onSendSms={onSendSms}
                    onStartNewSms={onStartNewSms}
                  />
                )}

                {showModule('automations', 'automacoes') && (
                  <AutomationsModule
                    rules={automationRules}
                    onToggleRule={onToggleRule}
                    onAddRule={onAddRule}
                    onDeleteRule={onDeleteRule}
                    onTestRule={onTestRule}
                  />
                )}

                {showModule('touchpad', 'controle') && (
                  <TouchpadModule
                    targetDeviceName={deviceName ?? t.common.unknownTarget}
                    onRemoteAction={onRemoteAction}
                    onSendText={onSendRemoteText}
                  />
                )}

                {showModule('remoteCommands', 'sistema') && (
                  <RemoteCommandsModule
                    commands={commands}
                    onExecuteCommand={onExecuteCommand}
                    onAddCommand={onAddCommand}
                    onDeleteCommand={onDeleteCommand}
                  />
                )}

                {showModule('fileBrowser', 'transferencia') && (
                  <FileBrowserModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    entries={remoteFiles}
                    onDownloadRemoteFile={onDownloadRemoteFile}
                  />
                )}

                {showModule('presentation', 'controle') && (
                  <PresentationModule onSlideChange={onSlideChange} />
                )}

                {showModule('deviceSpecs', 'sistema') && (
                  <DeviceSpecsModule
                    localSpecs={localSpecs}
                    remoteSpecs={remoteSpecs}
                    connectedDeviceName={isConnected ? deviceName : null}
                    onRefreshSpecs={onRefreshSpecs}
                    onNotify={onNotify}
                  />
                )}

                {showModule('taskManager', 'sistema') && (
                  <TaskManagerModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    onLoad={onLoadProcesses}
                    onKill={onKillProcess}
                  />
                )}

                {showModule('powerSession', 'sistema') && (
                  <PowerSessionModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    localInfo={localPowerInfo}
                    onRefreshInfo={onRefreshPowerInfo}
                    onWake={onWakePc}
                    onSession={onSessionAction}
                  />
                )}

                {showModule('deviceFinder', 'controle') && (
                  <DeviceFinderModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    onTorch={onTorch}
                    onAlert={onFinderAlert}
                  />
                )}

                {showModule('appAudioMixer', 'controle') && (
                  <AppAudioMixerModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    onLoad={onLoadAudioStreams}
                    onSetStream={onSetAudioStream}
                  />
                )}

                {showModule('remoteFileBrowser', 'transferencia') && (
                  <RemoteFileBrowserModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    device={selectedDevice}
                  />
                )}

                {showModule('wirelessAudioSink', 'controle') && (
                  <WirelessAudioSinkModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    device={selectedDevice}
                  />
                )}

                {showModule('remoteCameraMic', 'controle') && (
                  <RemoteCameraMicModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    device={selectedDevice}
                  />
                )}

                {showModule('screenMirror', 'controle') && (
                  <ScreenMirrorModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    device={selectedDevice}
                  />
                )}

                {showModule('richNotifications', 'sistema') && (
                  <RichNotificationsModule
                    notifications={notifications}
                    deviceName={deviceName}
                    isConnected={isConnected}
                    onAction={onRichNotificationAction}
                    onDismiss={onRichNotificationDismiss}
                  />
                )}
              </div>
            )}
          </>
        ) : selectedDevice?.state === 'available' ? (
          <div className="accent-panel rounded-2xl p-8 sm:p-10 text-center space-y-4 max-w-xl mx-auto mt-6">
            <div
              className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
                border: '1px solid rgba(var(--accent-rgb), 0.4)',
              }}
            >
              <ShieldAlert className="w-7 h-7" style={{color: 'var(--accent-color)'}} />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display font-bold text-lg text-[#FAFAFA]">
                {t.devices.readyToPairTitle}
              </h3>
              <p className="text-sm text-[#A1A1AA]">
                {fmt(t.devices.readyToPairDesc, {
                  name: selectedDevice.name,
                  ip: selectedDevice.ip,
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onRequestPairing(selectedDevice, 'code')}
                className="h-11 px-5 rounded-xl text-sm font-semibold text-white cursor-pointer neon-glow-accent"
                style={{backgroundColor: 'var(--accent-color)'}}
              >
                {t.devices.requestSecurePairingBtn}
              </button>
              <button
                type="button"
                onClick={() => onRequestPairing(selectedDevice, 'qr')}
                className="h-11 px-4 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-sm font-medium text-[#FAFAFA] inline-flex items-center gap-2 cursor-pointer"
              >
                <QrCode className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
                <span>{t.devices.pairQrBtn}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="accent-panel rounded-2xl p-8 sm:p-10 text-center space-y-3 max-w-xl mx-auto mt-6">
            <WifiOff className="w-10 h-10 mx-auto text-[#71717A]" />
            <h3 className="font-display font-bold text-lg text-[#FAFAFA]">
              {t.devices.offlineTitle}
            </h3>
            <p className="text-sm text-[#A1A1AA]">
              {fmt(t.devices.offlineDesc, {name: selectedDevice?.name ?? t.common.unknownTarget})}
              {selectedDevice?.lastSeen
                ? ` ${t.devices.lastSeenPrefix} ${selectedDevice.lastSeen}.`
                : ''}
            </p>
            <button
              type="button"
              onClick={onScanDevices}
              className="h-10 px-4 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] cursor-pointer"
            >
              {t.devices.searchAgain}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
