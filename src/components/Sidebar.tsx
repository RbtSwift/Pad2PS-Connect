import {
  BatteryCharging,
  BatteryMedium,
  Laptop,
  Monitor,
  QrCode,
  Radar,
  RefreshCw,
  Smartphone,
  Tablet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {Device, DeviceKind, HostMachineInfo} from '../types/connect';
import {Pad2PSConnectLogo} from './Pad2PSConnectLogo';

interface SidebarProps {
  hostInfo: HostMachineInfo;
  devices: Device[];
  selectedDeviceId: string | null;
  isScanning: boolean;
  onSelectDevice: (deviceId: string) => void;
  onScanDevices: () => void;
  onRequestPairing: (device: Device) => void;
  onOpenQrPairing: () => void;
}

function getDeviceIcon(kind: DeviceKind) {
  switch (kind) {
    case 'phone':
      return Smartphone;
    case 'tablet':
      return Tablet;
    case 'laptop':
      return Laptop;
    default:
      return Monitor;
  }
}

export function Sidebar({
  hostInfo,
  devices,
  selectedDeviceId,
  isScanning,
  onSelectDevice,
  onScanDevices,
  onRequestPairing,
  onOpenQrPairing,
}: SidebarProps) {
  const connected = devices.filter((d) => d.state === 'connected');
  const available = devices.filter((d) => d.state === 'available');
  const offline = devices.filter((d) => d.state === 'offline');

  return (
    <aside
      aria-label="Dispositivos na rede local"
      className="w-[300px] xl:w-[320px] shrink-0 h-full bg-[#0D0D11]/95 border-r border-zinc-800/80 flex flex-col"
    >
      {/* Brand Header */}
      <div className="px-5 pt-5 pb-4 border-b border-zinc-800/70">
        <Pad2PSConnectLogo />
      </div>

      {/* Local Machine Network Card (Zero fake hardware) */}
      <div className="px-4 py-3.5 border-b border-zinc-800/70">
        <div className="rounded-xl bg-[#121216] border border-zinc-800/90 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                  hostInfo.online
                    ? 'bg-emerald-500/10 border-emerald-500/25'
                    : 'bg-zinc-800/50 border-zinc-700'
                }`}
              >
                {hostInfo.online ? (
                  <Wifi className="w-4 h-4 text-emerald-400" />
                ) : (
                  <WifiOff className="w-4 h-4 text-zinc-400" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                  {hostInfo.hostname} · {hostInfo.platformLabel}
                </p>
                <p className="text-[11px] text-[#A1A1AA] truncate">
                  {hostInfo.networkLabel}
                </p>
              </div>
            </div>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                hostInfo.online
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                  : 'bg-zinc-500'
              }`}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] pt-1 border-t border-zinc-800/80">
            <span className="text-[#71717A]">Endereço LAN</span>
            <span className="font-mono text-[#D4D4D8] tabular-nums">
              {hostInfo.localIpLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onScanDevices}
              disabled={isScanning}
              className="flex-1 h-10 rounded-lg font-medium text-xs text-white flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.16)',
                border: '1px solid rgba(var(--accent-rgb), 0.42)',
                boxShadow: isScanning ? 'var(--accent-glow)' : undefined,
              }}
            >
              {isScanning ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" style={{color: 'var(--accent-color)'}} />
                  <span>Buscando...</span>
                </>
              ) : (
                <>
                  <Radar className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
                  <span>Buscar Dispositivos</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenQrPairing}
              title="Parear via QR Code"
              aria-label="Parear via QR Code"
              className="w-10 h-10 rounded-lg bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-[#FAFAFA] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
            </button>
          </div>
        </div>
      </div>

      {/* Categorized Devices List or Empty State */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div className="px-2 flex items-center justify-between text-[11px] font-mono text-[#71717A] tabular-nums">
          <span>Conectados: {connected.length}</span>
          <span>Disp.: {available.length}</span>
          <span>Pareados: {offline.length}</span>
        </div>

        {devices.length === 0 ? (
          <div className="rounded-2xl bg-[#121216]/75 border border-zinc-800/80 p-5 text-center space-y-3.5">
            <div
              className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.12)',
                border: '1px solid rgba(var(--accent-rgb), 0.32)',
              }}
            >
              <Radar className="w-6 h-6" style={{color: 'var(--accent-color)'}} />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#FAFAFA]">
                Nenhum dispositivo encontrado na rede local
              </p>
              <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                Certifique-se de que ambos os aparelhos estão conectados no mesmo Wi-Fi.
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={onScanDevices}
                disabled={isScanning}
                className="w-full h-9 rounded-lg text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-65"
                style={{backgroundColor: 'var(--accent-color)'}}
              >
                <Radar className="w-3.5 h-3.5" />
                <span>{isScanning ? 'Buscando na rede...' : 'Buscar Dispositivos'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenQrPairing}
                className="w-full h-9 rounded-lg bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-xs font-medium text-[#D4D4D8] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
                <span>Parear via QR Code</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {connected.length > 0 && (
              <section aria-label="Dispositivos conectados">
                <div className="px-2 mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Conectados ({connected.length})
                  </span>
                </div>
                <div className="space-y-1.5">
                  {connected.map((device) => {
                    const Icon = getDeviceIcon(device.kind);
                    const isSelected = device.id === selectedDeviceId;
                    return (
                      <button
                        key={device.id}
                        type="button"
                        onClick={() => onSelectDevice(device.id)}
                        className={`w-full text-left rounded-xl p-3 transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-[#17171E] neon-glow-accent'
                            : 'bg-[#121216]/70 border-zinc-800/80 hover:bg-[#16161C] hover:border-zinc-700'
                        }`}
                        style={
                          isSelected
                            ? {borderColor: 'rgba(var(--accent-rgb), 0.55)'}
                            : undefined
                        }
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative w-9 h-9 rounded-lg bg-[#0B0B0F] border border-zinc-800 flex items-center justify-center shrink-0">
                              <Icon
                                className="w-4 h-4"
                                style={isSelected ? {color: 'var(--accent-color)'} : {color: '#FAFAFA'}}
                              />
                              <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400 border border-[#0B0B0F]" />
                              </span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#FAFAFA] truncate">
                                {device.name}
                              </p>
                              <p className="text-[11px] font-mono text-[#A1A1AA] tabular-nums truncate">
                                {device.ip}
                                {device.latencyMs !== undefined ? ` · ${device.latencyMs}ms` : ''}
                              </p>
                            </div>
                          </div>

                          {device.battery !== null && (
                            <div className="flex items-center gap-1 text-[11px] font-mono text-emerald-400 tabular-nums shrink-0 pt-0.5">
                              {device.charging ? (
                                <BatteryCharging className="w-3.5 h-3.5" />
                              ) : (
                                <BatteryMedium className="w-3.5 h-3.5" />
                              )}
                              <span>{device.battery}%</span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {available.length > 0 && (
              <section aria-label="Dispositivos disponíveis na rede">
                <div className="px-2 mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Disponíveis na Rede ({available.length})
                  </span>
                </div>
                <div className="space-y-1.5">
                  {available.map((device) => {
                    const Icon = getDeviceIcon(device.kind);
                    const isSelected = device.id === selectedDeviceId;
                    return (
                      <div
                        key={device.id}
                        onClick={() => onSelectDevice(device.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectDevice(device.id);
                          }
                        }}
                        className={`w-full text-left rounded-xl p-3 transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-[#17171E]'
                            : 'bg-[#121216]/60 border-zinc-800/70 hover:bg-[#16161C]'
                        }`}
                        style={
                          isSelected
                            ? {borderColor: 'rgba(var(--accent-rgb), 0.45)'}
                            : undefined
                        }
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-[#0B0B0F] border border-zinc-800 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-amber-400" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[#FAFAFA] truncate">
                              {device.name}
                            </p>
                            <p className="text-[11px] font-mono text-[#A1A1AA] tabular-nums truncate">
                              {device.ip} · Aguardando par
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRequestPairing(device);
                          }}
                          className="mt-2.5 w-full h-9 rounded-lg text-xs font-medium text-[#FAFAFA] bg-[#1C1C24] hover:bg-[#24242F] border border-zinc-700/80 transition-colors cursor-pointer"
                        >
                          Solicitar Pareamento
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {offline.length > 0 && (
              <section aria-label="Dispositivos pareados offline">
                <div className="px-2 mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                    Pareados · Offline ({offline.length})
                  </span>
                </div>
                <div className="space-y-1.5">
                  {offline.map((device) => {
                    const Icon = getDeviceIcon(device.kind);
                    const isSelected = device.id === selectedDeviceId;
                    return (
                      <button
                        key={device.id}
                        type="button"
                        onClick={() => onSelectDevice(device.id)}
                        className={`w-full text-left rounded-xl p-3 transition-all cursor-pointer border opacity-75 hover:opacity-100 ${
                          isSelected
                            ? 'bg-[#17171E] opacity-100'
                            : 'bg-[#121216]/40 border-zinc-800/60 hover:bg-[#15151B]'
                        }`}
                        style={
                          isSelected
                            ? {borderColor: 'rgba(var(--accent-rgb), 0.4)'}
                            : undefined
                        }
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-[#0B0B0F] border border-zinc-800 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-[#71717A]" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[#D4D4D8] truncate">
                              {device.name}
                            </p>
                            <p className="text-[11px] text-[#71717A] truncate">
                              Offline{device.lastSeen ? ` · ${device.lastSeen}` : ''}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
