import {
  Activity,
  BatteryCharging,
  BatteryMedium,
  BellRing,
  Laptop,
  Monitor,
  MoreVertical,
  QrCode,
  Radar,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Unlink,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {useI18n} from '../i18n';
import type {Device} from '../types/connect';

interface DeviceHeaderProps {
  device: Device | null;
  compact?: boolean;
  isScanning?: boolean;
  activePluginsCount: number;
  totalPluginsCount: number;
  onScanDevices: () => void;
  onOpenQrPairing: () => void;
  onPing: (device: Device) => void;
  onFindDevice: (device: Device) => void;
  onOpenPluginSettings: () => void;
  onUnpair: (device: Device) => void;
}

function getDeviceIcon(device: Device) {
  if (device.deviceType === 'mobile') {
    return device.kind === 'tablet' ? Tablet : Smartphone;
  }
  return device.kind === 'laptop' ? Laptop : Monitor;
}

export function DeviceHeader({
  device,
  compact = false,
  isScanning = false,
  activePluginsCount,
  totalPluginsCount,
  onScanDevices,
  onOpenQrPairing,
  onPing,
  onFindDevice,
  onOpenPluginSettings,
  onUnpair,
}: DeviceHeaderProps) {
  const {t} = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  if (!device) {
    return (
      <header className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#0B0B0F] border border-zinc-800 flex items-center justify-center shrink-0">
            <Wifi className="w-6 h-6" style={{color: 'var(--accent-color)'}} />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display font-bold text-base sm:text-lg text-[#FAFAFA] truncate">
              {t.devices.noneConnectedTitle}
            </h2>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              {t.devices.noneConnectedDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onScanDevices}
            disabled={isScanning}
            className="h-10 px-3.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer disabled:opacity-70"
            style={{backgroundColor: 'var(--accent-color)'}}
          >
            <Radar className="w-4 h-4 shrink-0" />
            <span>{isScanning ? t.devices.searching : t.devices.searchDevices}</span>
          </button>

          <button
            type="button"
            onClick={onOpenQrPairing}
            className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#22222D] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-4 h-4 shrink-0" style={{color: 'var(--accent-color)'}} />
            <span>{compact ? t.devices.scanQr : t.devices.pairQr}</span>
          </button>

          {!compact && (
            <button
              type="button"
              onClick={onOpenPluginSettings}
              className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#22222D] border border-zinc-700/80 text-xs font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" style={{color: 'var(--accent-color)'}} />
              <span>
                {t.devices.settingsButton} ({activePluginsCount}/{totalPluginsCount})
              </span>
            </button>
          )}
        </div>
      </header>
    );
  }

  const Icon = getDeviceIcon(device);
  const isConnected = device.state === 'connected';
  const isAvailable = device.state === 'available';

  return (
    <header className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#0B0B0F] border flex items-center justify-center shrink-0"
          style={{
            borderColor: isConnected
              ? 'rgba(var(--accent-rgb), 0.45)'
              : 'rgba(113, 113, 122, 0.35)',
          }}
        >
          <Icon
            className="w-6 h-6 sm:w-7 sm:h-7"
            style={isConnected ? {color: 'var(--accent-color)'} : {color: '#A1A1AA'}}
          />
          {isConnected ? (
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400 border-2 border-[#0B0B0F]" />
            </span>
          ) : (
            <span
              className={`absolute -top-1 -right-1 w-3 h-3 rounded-full border-2 border-[#0B0B0F] ${
                isAvailable ? 'bg-amber-400' : 'bg-zinc-500'
              }`}
            />
          )}
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#FAFAFA] truncate">
              {device.name}
            </h2>
            <span
              className={`text-xs font-medium ${
                isConnected
                  ? 'text-emerald-400'
                  : isAvailable
                  ? 'text-amber-400'
                  : 'text-[#71717A]'
              }`}
            >
              {isConnected
                ? t.devices.connected
                : isAvailable
                ? t.devices.available
                : t.devices.offline}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A1A1AA]">
            <span>{device.deviceType === 'mobile' ? t.devices.typeMobile : t.devices.typePc}</span>
            <span aria-hidden="true" className="text-zinc-600">
              ·
            </span>
            <span className="truncate">{device.os}</span>
            <span aria-hidden="true" className="text-zinc-600">
              ·
            </span>
            <span className="font-mono text-[#D4D4D8] tabular-nums">{device.ip}</span>

            {isConnected && device.battery !== null && (
              <>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-emerald-400 tabular-nums">
                  {device.charging ? (
                    <BatteryCharging className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <BatteryMedium className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {device.battery}%{device.charging ? ` (${t.devices.charging})` : ''}
                  </span>
                </span>
              </>
            )}

            {!isConnected && device.lastSeen && (
              <>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-[#71717A]">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>{device.lastSeen}</span>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isConnected && (
          <>
            <button
              type="button"
              onClick={() => onPing(device)}
              className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#22222D] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{t.devices.ping}</span>
            </button>

            <button
              type="button"
              onClick={() => onFindDevice(device)}
              className="h-10 px-3.5 rounded-xl text-xs font-medium text-white inline-flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.18)',
                border: '1px solid rgba(var(--accent-rgb), 0.45)',
              }}
            >
              <BellRing className="w-4 h-4 shrink-0" style={{color: 'var(--accent-color)'}} />
              <span>{compact ? t.devices.alarmShort : t.devices.alarm}</span>
            </button>

            {!compact && (
              <button
                type="button"
                onClick={onOpenPluginSettings}
                className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#22222D] border border-zinc-700/80 text-xs font-medium text-[#D4D4D8] hover:text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" style={{color: 'var(--accent-color)'}} />
                <span>
                  {t.devices.modulesSummary} ({activePluginsCount}/{totalPluginsCount})
                </span>
              </button>
            )}
          </>
        )}

        {(isConnected || device.state === 'offline') && (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label={t.devices.moreOptions}
              className="w-10 h-10 rounded-xl bg-[#1A1A22] hover:bg-[#22222D] border border-zinc-700/80 text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 z-50 w-52 rounded-xl bg-[#121216] border border-zinc-700/90 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.85)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onUnpair(device);
                  }}
                  className="w-full px-3 py-2.5 rounded-lg text-left text-xs text-red-400 hover:bg-red-500/10 flex items-center gap-2.5 cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>{t.devices.unpairDevice}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
