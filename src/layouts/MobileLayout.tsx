import {
  Laptop,
  Monitor,
  QrCode,
  Radar,
  RefreshCw,
  SlidersHorizontal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {AutomationsModule} from '../components/AutomationsModule';
import {ClipboardModule} from '../components/ClipboardModule';
import {DeviceHeader} from '../components/DeviceHeader';
import {FileBrowserModule} from '../components/FileBrowserModule';
import {FileTransferModule} from '../components/FileTransferModule';
import {MediaControlModule} from '../components/MediaControlModule';
import {MobileNav} from '../components/MobileNav';
import {NotificationsModule} from '../components/NotificationsModule';
import {Pad2PSConnectLogo} from '../components/Pad2PSConnectLogo';
import {PresentationModule} from '../components/PresentationModule';
import {RemoteCommandsModule} from '../components/RemoteCommandsModule';
import {SmsMessagesModule} from '../components/SmsMessagesModule';
import {TouchpadModule} from '../components/TouchpadModule';
import type {
  AutomationRule,
  Device,
  HostMachineInfo,
  MediaTrackState,
  MobileTab,
  NotificationItem,
  PluginId,
  RemoteCommand,
  RemoteFsEntry,
  SmsConversation,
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
  onChangeTab: (tab: MobileTab) => void;
  onSelectDevice: (id: string) => void;
  onScanDevices: () => void;
  onRequestPairing: (device: Device, mode?: 'code' | 'qr' | 'scan') => void;
  onOpenScanQr: () => void;
  onPing: (device: Device) => void;
  onFindDevice: (device: Device) => void;
  onOpenPluginSettings: () => void;
  onUnpair: (device: Device) => void;
  onSendFiles: (files: Array<{name: string; sizeLabel: string; fileType: TransferFileType}>) => void;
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
  onAddRule: (
    triggerKey: string,
    triggerLabel: string,
    actionKey: string,
    actionLabel: string
  ) => void;
  onDeleteRule: (id: string) => void;
  onTestRule: (rule: AutomationRule) => void;
  onExecuteCommand: (cmd: RemoteCommand) => void;
  onAddCommand: (name: string, command: string) => void;
  onSlideChange: (slide: number) => void;
  onDownloadRemoteFile: (entry: RemoteFsEntry, fullPath: string) => void;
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
  onChangeTab,
  onSelectDevice,
  onScanDevices,
  onRequestPairing,
  onOpenScanQr,
  onPing,
  onFindDevice,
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
  onSlideChange,
  onDownloadRemoteFile,
}: MobileLayoutProps) {
  const activePluginsCount = Object.values(enabledPlugins).filter(Boolean).length;
  const totalPluginsCount = Object.keys(enabledPlugins).length;
  const isConnected = selectedDevice?.state === 'connected';
  const showModules = selectedDevice === null || isConnected;
  const deviceName = selectedDevice?.name ?? null;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#09090B] cyber-grid-bg overflow-hidden">
      {/* Compact Mobile Top Header */}
      <header className="shrink-0 bg-[#0D0D12]/95 border-b border-zinc-800/80 px-4 py-3 flex items-center justify-between gap-2">
        <Pad2PSConnectLogo compact />

        <div className="flex items-center gap-2 shrink-0">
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
            <span className="max-w-[110px] truncate">
              {selectedDevice?.name ?? 'Sem conexão'}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenPluginSettings}
            aria-label="Configurar módulos e tema"
            title="Configurar Módulos e Tema"
            className="w-10 h-10 rounded-xl bg-[#15151D] border border-zinc-800 text-[#D4D4D8] flex items-center justify-center cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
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
                    {hostInfo.hostname} · {hostInfo.platformLabel}
                  </p>
                  <p className="text-[11px] font-mono text-[#A1A1AA] truncate">
                    {hostInfo.networkLabel} · {hostInfo.localIpLabel}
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

            {/* Discovered Computers List + Scan QR Code */}
            <section className="accent-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#FAFAFA]">
                  Dispositivos na Rede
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
                    <span>Escanear QR</span>
                  </button>

                  <button
                    type="button"
                    onClick={onScanDevices}
                    disabled={isScanning}
                    className="h-9 px-2.5 rounded-xl bg-[#1A1A22] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-65"
                  >
                    {isScanning ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" style={{color: 'var(--accent-color)'}} />
                    ) : (
                      <Radar className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
                    )}
                    <span>{isScanning ? 'Buscando...' : 'Buscar'}</span>
                  </button>
                </div>
              </div>

              {devices.length === 0 ? (
                <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-5 text-center space-y-2.5">
                  <Radar className="w-7 h-7 mx-auto" style={{color: 'var(--accent-color)'}} />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#FAFAFA]">
                      Nenhum dispositivo encontrado na rede local
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                      Certifique-se de que ambos estão conectados no mesmo Wi-Fi.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {devices.map((dev) => {
                    const selected = dev.id === selectedDevice?.id;
                    const Icon = dev.kind === 'laptop' ? Laptop : Monitor;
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
                          selected
                            ? 'bg-[#171720]'
                            : 'bg-[#0B0B0F] border-zinc-800/80'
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
                              {dev.ip} ·{' '}
                              {dev.state === 'connected'
                                ? 'Conectado'
                                : dev.state === 'available'
                                ? 'Disponível'
                                : 'Offline'}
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
                            Parear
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
                {enabledPlugins.touchpad && (
                  <TouchpadModule
                    targetDeviceName={deviceName ?? 'Dispositivo na rede local'}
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
                {enabledPlugins.remoteCommands && (
                  <RemoteCommandsModule
                    commands={commands}
                    onExecuteCommand={onExecuteCommand}
                    onAddCommand={onAddCommand}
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
  return (
    <div className="accent-panel rounded-2xl p-6 text-center space-y-3">
      <p className="font-display font-bold text-base text-[#FAFAFA]">
        {device.name} não está conectado
      </p>
      <p className="text-xs text-[#A1A1AA]">
        {device.state === 'available'
          ? 'Finalize o pareamento para desbloquear estes controles.'
          : 'Conecte o dispositivo à mesma rede Wi-Fi para continuar.'}
      </p>
      {device.state === 'available' && (
        <button
          type="button"
          onClick={onRequestPairing}
          className="h-11 px-5 rounded-xl text-xs font-semibold text-white cursor-pointer"
          style={{backgroundColor: 'var(--accent-color)'}}
        >
          Solicitar Pareamento
        </button>
      )}
    </div>
  );
}
