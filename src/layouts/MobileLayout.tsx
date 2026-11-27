import {
  Globe,
  Laptop,
  Monitor,
  QrCode,
  Radar,
  RefreshCw,
  Settings2,
  Smartphone,
  Tablet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {AppAudioMixerModule} from '../components/AppAudioMixerModule';
import {AutomationsModule} from '../components/AutomationsModule';
import {ClipboardModule} from '../components/ClipboardModule';
import {DeviceFinderModule} from '../components/DeviceFinderModule';
import {DeviceHeader} from '../components/DeviceHeader';
import {DeviceSpecsModule} from '../components/DeviceSpecsModule';
import {FileBrowserModule} from '../components/FileBrowserModule';
import {FileTransferModule} from '../components/FileTransferModule';
import {MediaControlModule} from '../components/MediaControlModule';
import {MobileNav} from '../components/MobileNav';
import {NotificationsModule} from '../components/NotificationsModule';
import {Pad2PSConnectLogo} from '../components/Pad2PSConnectLogo';
import {PowerSessionModule} from '../components/PowerSessionModule';
import {PresentationModule} from '../components/PresentationModule';
import {RemoteCommandsModule} from '../components/RemoteCommandsModule';
import {RichNotificationsModule} from '../components/RichNotificationsModule';
import {RemoteCameraMicModule} from '../components/RemoteCameraMicModule';
import {RemoteFileBrowserModule} from '../components/RemoteFileBrowserModule';
import {ScreenMirrorModule} from '../components/ScreenMirrorModule';
import {WirelessAudioSinkModule} from '../components/WirelessAudioSinkModule';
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
  MobileTab,
  NotificationItem,
  PluginId,
  RemoteCommand,
  RemoteFsEntry,
  SmsConversation,
  ToastMessage,
  TransferFileType,
  TransferItem,
} from '../types/connect';

interface MobileLayoutProps {
  hostInfo: HostMachineInfo;
  devices: Device[];
  selectedDevice: Device | null;
  activeTab: MobileTab;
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
  onChangeTab: (tab: MobileTab) => void;
  onSelectDevice: (id: string) => void;
  onScanDevices: () => void;
  onRequestPairing: (device: Device, mode?: 'code' | 'qr' | 'scan') => void;
  onOpenScanQr: () => void;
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

function getDeviceIcon(device: Device) {
  if (device.deviceType === 'mobile') {
    return device.kind === 'tablet' ? Tablet : Smartphone;
  }
  return device.kind === 'laptop' ? Laptop : Monitor;
}

export function MobileLayout({
  hostInfo,
  devices,
  selectedDevice,
  activeTab,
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
  onChangeTab,
  onSelectDevice,
  onScanDevices,
  onRequestPairing,
  onOpenScanQr,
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
}: MobileLayoutProps) {
  const {locale, setLocale, t} = useI18n();
  const activePluginsCount = Object.values(enabledPlugins).filter(Boolean).length;
  const totalPluginsCount = Object.keys(enabledPlugins).length;
  const isConnected = selectedDevice?.state === 'connected';
  const isRemoteMobile = selectedDevice?.deviceType === 'mobile';
  const showModules = selectedDevice === null || isConnected;
  const deviceName = selectedDevice?.name ?? null;

  const hostName = hostInfo.customName || t.brand.hostDefaultName;
  const hostPlatform = t.brand.platforms[hostInfo.platformKey];
  const hostNetwork = hostInfo.online ? t.brand.networkActive : t.brand.networkOffline;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#09090B] cyber-grid-bg overflow-hidden">
      {/* Compact Mobile Top Header */}
      <header className="shrink-0 bg-[#0D0D12]/95 border-b border-zinc-800/80 px-4 py-3 flex items-center justify-between gap-2">
        <Pad2PSConnectLogo compact />

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#D4D4D8] bg-[#14141B] border border-zinc-800 rounded-lg px-2 py-1 tabular-nums">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected
                  ? 'bg-emerald-400 animate-pulse'
                  : selectedDevice?.state === 'available'
                  ? 'bg-amber-400'
                  : 'bg-zinc-500'
              }`}
            />
            <span className="max-w-[92px] truncate">
              {selectedDevice?.name ?? t.brand.noConnection}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLocale(locale === 'pt-BR' ? 'en-US' : 'pt-BR')}
            aria-label={t.settings.languageLabel}
            title={t.settings.languageLabel}
            className="h-9 px-2 rounded-xl bg-[#15151D] border border-zinc-800 text-[10px] font-mono font-semibold text-[#D4D4D8] inline-flex items-center gap-1 cursor-pointer"
          >
            <Globe className="w-3 h-3" style={{color: 'var(--accent-color)'}} />
            <span>{locale === 'pt-BR' ? 'PT' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenGeneralSettings}
            aria-label={t.settings.openAria}
            title={t.settings.openAria}
            className="w-9 h-9 rounded-xl bg-[#15151D] border border-zinc-800 text-[#D4D4D8] flex items-center justify-center cursor-pointer"
          >
            <Settings2 className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
          </button>
        </div>
      </header>

      {/* Mobile Scrollable Tab Body */}
      <main className="flex-1 min-h-0 overflow-y-auto px-3.5 py-4 space-y-4">
        {activeTab === 'home' && (
          <>
            {/* Local Device Network Strip (Zero fake hardware) */}
            <div className="rounded-xl bg-[#121216] border border-zinc-800/90 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {hostInfo.online ? (
                  <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <WifiOff className="w-4 h-4 text-zinc-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                    {hostName} · {hostPlatform}
                  </p>
                  <p className="text-[11px] font-mono text-[#A1A1AA] truncate">
                    {hostNetwork} · {t.brand.waitingNetwork}
                  </p>
                </div>
              </div>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hostInfo.online ? 'bg-emerald-400' : 'bg-zinc-500'
                }`}
              />
            </div>

            {/* Active Device Banner */}
            <DeviceHeader
              device={selectedDevice}
              compact
              isScanning={isScanning}
              activePluginsCount={activePluginsCount}
              totalPluginsCount={totalPluginsCount}
              onScanDevices={onScanDevices}
              onOpenQrPairing={onOpenScanQr}
              onPing={onPing}
              onFindDevice={onFindDevice}
              onOpenPluginSettings={onOpenPluginSettings}
              onUnpair={onUnpair}
            />

            {/* Discovered Peers List + Scan QR Code */}
            <section className="accent-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#FAFAFA]">
                  {t.devices.listTitle}
                </h3>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenScanQr}
                    className="h-9 px-2.5 rounded-xl text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: 'rgba(var(--accent-rgb), 0.18)',
                      border: '1px solid rgba(var(--accent-rgb), 0.42)',
                    }}
                  >
                    <QrCode className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
                    <span>{t.devices.scanQr}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onScanDevices}
                    disabled={isScanning}
                    className="h-9 px-2.5 rounded-xl bg-[#1A1A22] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-65"
                  >
                    {isScanning ? (
                      <RefreshCw
                        className="w-3.5 h-3.5 animate-spin"
                        style={{color: 'var(--accent-color)'}}
                      />
                    ) : (
                      <Radar className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
                    )}
                    <span>{isScanning ? t.devices.searching : t.devices.searchShort}</span>
                  </button>
                </div>
              </div>

              {devices.length === 0 ? (
                <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-5 text-center space-y-2.5">
                  <Radar className="w-7 h-7 mx-auto" style={{color: 'var(--accent-color)'}} />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#FAFAFA]">{t.devices.emptyTitle}</p>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                      {t.devices.emptyDesc}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {devices.map((dev) => {
                    const selected = dev.id === selectedDevice?.id;
                    const Icon = getDeviceIcon(dev);
                    return (
                      <div
                        key={dev.id}
                        onClick={() => onSelectDevice(dev.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectDevice(dev.id);
                          }
                        }}
                        className={`rounded-xl p-3 border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                          selected ? 'bg-[#171720]' : 'bg-[#0B0B0F] border-zinc-800/80'
                        }`}
                        style={
                          selected
                            ? {borderColor: 'rgba(var(--accent-rgb), 0.5)'}
                            : undefined
                        }
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className="w-5 h-5 shrink-0"
                            style={
                              dev.state === 'connected'
                                ? {color: 'var(--accent-color)'}
                                : {color: '#A1A1AA'}
                            }
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                              {dev.name}
                            </p>
                            <p className="text-[11px] font-mono text-[#A1A1AA] tabular-nums truncate">
                              {dev.deviceType === 'mobile'
                                ? t.devices.typeMobile
                                : t.devices.typePc}{' '}
                              · {dev.ip} ·{' '}
                              {dev.state === 'connected'
                                ? t.devices.connected
                                : dev.state === 'available'
                                ? t.devices.availableShort
                                : t.devices.offlineShort}
                            </p>
                          </div>
                        </div>

                        {dev.state === 'available' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRequestPairing(dev, 'code');
                            }}
                            className="h-9 px-3 rounded-lg text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                            style={{backgroundColor: 'var(--accent-color)'}}
                          >
                            {t.devices.pair}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {showModules && enabledPlugins.clipboard && (
              <ClipboardModule
                deviceName={deviceName}
                clipboardText={clipboardText}
                autoSync={clipboardAutoSync}
                onToggleAutoSync={onToggleClipboardAutoSync}
                onCopyText={onCopyClipboard}
                onPushClipboard={onPushClipboard}
              />
            )}
          </>
        )}

        {activeTab === 'control' && (
          <>
            {!showModules && selectedDevice ? (
              <DisconnectedMobileNotice
                device={selectedDevice}
                onRequestPairing={() => onRequestPairing(selectedDevice, 'code')}
              />
            ) : (
              <>
                {isRemoteMobile && (
                  <div
                    className="rounded-xl bg-[#121216] border px-3.5 py-2.5 flex items-center gap-2 text-[11px] text-[#D4D4D8]"
                    style={{borderColor: 'rgba(var(--accent-rgb), 0.35)'}}
                  >
                    <Smartphone
                      className="w-3.5 h-3.5 shrink-0"
                      style={{color: 'var(--accent-color)'}}
                    />
                    <span>{t.desktop.mobilePeerBadge}</span>
                  </div>
                )}

                {!isRemoteMobile && enabledPlugins.touchpad && (
                  <TouchpadModule
                    targetDeviceName={deviceName ?? t.common.unknownTarget}
                    allowGamepadMode
                    onRemoteAction={onRemoteAction}
                    onSendText={onSendRemoteText}
                  />
                )}
                {enabledPlugins.mediaControl && (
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
                {enabledPlugins.presentation && (
                  <PresentationModule onSlideChange={onSlideChange} />
                )}
                {!isRemoteMobile && enabledPlugins.taskManager && (
                  <TaskManagerModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    onLoad={onLoadProcesses}
                    onKill={onKillProcess}
                  />
                )}
                {!isRemoteMobile && enabledPlugins.powerSession && (
                  <PowerSessionModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    localInfo={localPowerInfo}
                    onRefreshInfo={onRefreshPowerInfo}
                    onWake={onWakePc}
                    onSession={onSessionAction}
                  />
                )}
                {!isRemoteMobile && enabledPlugins.appAudioMixer && (
                  <AppAudioMixerModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    onLoad={onLoadAudioStreams}
                    onSetStream={onSetAudioStream}
                  />
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'files' && (
          <>
            {!showModules && selectedDevice ? (
              <DisconnectedMobileNotice
                device={selectedDevice}
                onRequestPairing={() => onRequestPairing(selectedDevice, 'code')}
              />
            ) : (
              <>
                {enabledPlugins.fileTransfer && (
                  <FileTransferModule
                    deviceName={deviceName}
                    transfers={transfers}
                    onSendFiles={onSendFiles}
                    onSendUrl={onSendUrl}
                    onOpenFolder={onOpenFolder}
                  />
                )}
                {enabledPlugins.fileBrowser && (
                  <FileBrowserModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    entries={remoteFiles}
                    onDownloadRemoteFile={onDownloadRemoteFile}
                  />
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'more' && (
          <>
            {!showModules && selectedDevice ? (
              <DisconnectedMobileNotice
                device={selectedDevice}
                onRequestPairing={() => onRequestPairing(selectedDevice, 'code')}
              />
            ) : (
              <>
                {enabledPlugins.automations && (
                  <AutomationsModule
                    rules={automationRules}
                    onToggleRule={onToggleRule}
                    onAddRule={onAddRule}
                    onDeleteRule={onDeleteRule}
                    onTestRule={onTestRule}
                  />
                )}
                {!isRemoteMobile && enabledPlugins.remoteCommands && (
                  <RemoteCommandsModule
                    commands={commands}
                    onExecuteCommand={onExecuteCommand}
                    onAddCommand={onAddCommand}
                    onDeleteCommand={onDeleteCommand}
                  />
                )}
                {enabledPlugins.notifications && (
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
                {enabledPlugins.sms && (
                  <SmsMessagesModule
                    deviceName={deviceName}
                    conversations={smsConversations}
                    onSendSms={onSendSms}
                    onStartNewSms={onStartNewSms}
                  />
                )}
                {enabledPlugins.deviceSpecs && (
                  <DeviceSpecsModule
                    localSpecs={localSpecs}
                    remoteSpecs={remoteSpecs}
                    connectedDeviceName={isConnected ? deviceName : null}
                    onRefreshSpecs={onRefreshSpecs}
                    onNotify={onNotify}
                  />
                )}
                {enabledPlugins.deviceFinder && (
                  <DeviceFinderModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    onTorch={onTorch}
                    onAlert={onFinderAlert}
                  />
                )}
                {enabledPlugins.remoteFileBrowser && (
                  <RemoteFileBrowserModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    device={selectedDevice}
                  />
                )}
                {enabledPlugins.wirelessAudioSink && (
                  <WirelessAudioSinkModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    device={selectedDevice}
                  />
                )}
                {enabledPlugins.remoteCameraMic && (
                  <RemoteCameraMicModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    device={selectedDevice}
                  />
                )}
                {enabledPlugins.screenMirror && (
                  <ScreenMirrorModule
                    deviceName={deviceName}
                    isConnected={isConnected}
                    device={selectedDevice}
                  />
                )}
                {enabledPlugins.richNotifications && (
                  <RichNotificationsModule
                    notifications={notifications}
                    deviceName={deviceName}
                    isConnected={isConnected}
                    onAction={onRichNotificationAction}
                    onDismiss={onRichNotificationDismiss}
                  />
                )}
              </>
            )}
          </>
        )}
      </main>

      <MobileNav
        activeTab={activeTab}
        onChangeTab={onChangeTab}
        unreadNotificationsCount={notifications.length}
      />
    </div>
  );
}

function DisconnectedMobileNotice({
  device,
  onRequestPairing,
}: {
  device: Device;
  onRequestPairing: () => void;
}) {
  const {t, fmt} = useI18n();
  return (
    <div className="accent-panel rounded-2xl p-6 text-center space-y-3">
      <p className="font-display font-bold text-base text-[#FAFAFA]">
        {fmt(t.devices.disconnectedTitle, {name: device.name})}
      </p>
      <p className="text-xs text-[#A1A1AA]">
        {device.state === 'available'
          ? t.devices.disconnectedAvailableDesc
          : t.devices.disconnectedOfflineDesc}
      </p>
      {device.state === 'available' && (
        <button
          type="button"
          onClick={onRequestPairing}
          className="h-11 px-5 rounded-xl text-xs font-semibold text-white cursor-pointer"
          style={{backgroundColor: 'var(--accent-color)'}}
        >
          {t.devices.requestPairing}
        </button>
      )}
    </div>
  );
}
