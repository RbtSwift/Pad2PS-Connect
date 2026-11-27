import {Camera, CheckCircle2, KeyRound, Loader2, QrCode, ShieldCheck, X} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {useI18n} from '../i18n';
import type {Device, HostMachineInfo} from '../types/connect';
import {QrCodeScanner} from './QrCodeScanner';

export type PairingModalMode = 'code' | 'qr' | 'scan';

export interface ScannedPairPayload {
  ip: string;
  port: number;
  deviceId: string;
  deviceName?: string;
  pairToken?: string;
}

export interface HostEndpoint {
  ip: string;
  port: number;
  deviceId: string;
  deviceName: string;
  pairToken?: string;
}

interface PairingModalProps {
  isOpen: boolean;
  device: Device | null;
  hostInfo: HostMachineInfo;
  hostEndpoint: HostEndpoint | null;
  initialMode?: PairingModalMode;
  canScanQr?: boolean;
  onAccept: (device: Device) => void;
  onReject: (device: Device) => void;
  onScanned: (payload: ScannedPairPayload) => void;
  onClose: () => void;
}

function parsePairPayload(raw: string): ScannedPairPayload | null {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || data.app !== 'Pad2PS-Connect') return null;
    const ip = typeof data.ip === 'string' ? data.ip : '';
    const port = Number(data.port);
    const deviceId = typeof data.deviceId === 'string' ? data.deviceId : '';
    if (!ip || !deviceId || !Number.isInteger(port) || port <= 0 || port > 65535) return null;
    return {
      ip,
      port,
      deviceId,
      deviceName: typeof data.deviceName === 'string' ? data.deviceName : undefined,
      pairToken: typeof data.pairToken === 'string' ? data.pairToken : undefined,
    };
  } catch {
    return null;
  }
}

export function PairingModal({
  isOpen,
  device,
  hostInfo,
  hostEndpoint,
  initialMode = 'code',
  canScanQr = false,
  onAccept,
  onReject,
  onScanned,
  onClose,
}: PairingModalProps) {
  const {t, fmt} = useI18n();
  const [mode, setMode] = useState<PairingModalMode>(initialMode);
  const [scanError, setScanError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setScanError(null);
  }, [isOpen, device, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeCode = device?.pairingCode?.trim() ?? '';
  const awaitingCode = Boolean(device) && activeCode.length === 0;
  const localHostName = hostInfo.customName || t.brand.hostDefaultName;
  const localPlatformName = t.brand.platforms[hostInfo.platformKey];
  const activeTitle = device?.name ?? localHostName;
  const activeSubtitle =
    device?.os || fmt(t.pairing.localSessionSubtitle, {platform: localPlatformName});
  const activeIp = device?.ip ?? t.brand.waitingNetwork;

  const qrPayloadJson = useMemo(
    () =>
      JSON.stringify({
        app: 'Pad2PS-Connect',
        v: 1,
        ip: hostEndpoint?.ip ?? '',
        port: hostEndpoint?.port ?? 0,
        deviceId: hostEndpoint?.deviceId ?? '',
        deviceName: localHostName,
        deviceType: hostInfo.deviceType,
        pairToken: hostEndpoint?.pairToken ?? '',
      }),
    [
      hostEndpoint?.ip,
      hostEndpoint?.port,
      hostEndpoint?.deviceId,
      hostEndpoint?.pairToken,
      localHostName,
      hostInfo.deviceType,
    ]
  );

  const canShowQr = Boolean(hostEndpoint?.ip && hostEndpoint?.port);

  const handleScanResult = useCallback(
    (raw: string) => {
      const payload = parsePairPayload(raw);
      if (!payload) {
        setScanError(t.pairing.invalidQr);
        return;
      }
      setScanError(null);
      onScanned(payload);
    },
    [onScanned, t.pairing.invalidQr]
  );

  if (!isOpen) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pairing-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#121216] border p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.9)] neon-glow-accent space-y-4"
        style={{borderColor: 'rgba(var(--accent-rgb), 0.42)'}}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.15)',
                border: '1px solid rgba(var(--accent-rgb), 0.4)',
              }}
            >
              <ShieldCheck className="w-5 h-5" style={{color: 'var(--accent-color)'}} />
            </div>
            <div>
              <h3
                id="pairing-modal-title"
                className="font-display font-bold text-lg text-[#FAFAFA]"
              >
                {t.pairing.title}
              </h3>
              <p className="text-xs text-[#A1A1AA]">
                {device ? t.pairing.confirmCodeDesc : t.pairing.qrSessionDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.pairing.closeModalAria}
            className="w-9 h-9 rounded-lg bg-[#1A1A22] hover:bg-[#24242F] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label={t.pairing.methodTablistAria}
          className={`grid ${canScanQr ? 'grid-cols-3' : 'grid-cols-2'} gap-1 rounded-xl bg-[#0B0B0F] border border-zinc-800 p-1`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'code'}
            onClick={() => setMode('code')}
            className={`h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'code' ? 'bg-[#1D1D26] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{t.pairing.tabCode}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'qr'}
            onClick={() => setMode('qr')}
            className={`h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'qr' ? 'bg-[#1D1D26] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{t.pairing.tabQr}</span>
          </button>

          {canScanQr && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'scan'}
              onClick={() => setMode('scan')}
              className={`h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'scan' ? 'bg-[#1D1D26] text-white' : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{t.pairing.tabScan}</span>
            </button>
          )}
        </div>

        {/* Device / Local Session Summary */}
        <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#FAFAFA] truncate">{activeTitle}</p>
            <p className="text-xs text-[#A1A1AA] truncate">{activeSubtitle}</p>
          </div>
          <span className="font-mono text-xs text-[#D4D4D8] tabular-nums shrink-0">
            {activeIp}
          </span>
        </div>

        {mode === 'code' && (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800 p-4 text-center space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              {t.pairing.verificationCodeLabel}
            </p>
            {activeCode ? (
              <>
                <p className="text-xs text-[#D4D4D8]">
                  {fmt(t.pairing.requestBanner, {name: activeTitle, code: activeCode})}
                </p>
                <p
                  className="font-mono font-bold text-3xl sm:text-4xl tracking-[0.22em] tabular-nums neon-text-accent"
                  style={{color: '#FAFAFA'}}
                >
                  {activeCode}
                </p>
              </>
            ) : (
              <div className="flex items-center justify-center gap-2 py-2 text-[#A1A1AA]">
                <Loader2 className="w-4 h-4 animate-spin" style={{color: 'var(--accent-color)'}} />
                <span className="text-xs">
                  {awaitingCode ? t.pairing.derivingCode : t.pairing.startPairingHint}
                </span>
              </div>
            )}
            <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-center gap-2 text-[11px] text-[#A1A1AA]">
              <KeyRound className="w-3.5 h-3.5 shrink-0" style={{color: 'var(--accent-color)'}} />
              <span className="font-mono truncate">
                {device?.fingerprint
                  ? `SHA-256: ${device.fingerprint}`
                  : t.pairing.awaitingPeerHint}
              </span>
            </div>
          </div>
        )}

        {mode === 'qr' && (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800 p-4 flex flex-col items-center gap-3">
            {canShowQr ? (
              <div
                className="p-3 rounded-xl bg-white shadow-inner"
                role="img"
                aria-label={t.pairing.qrAriaLabel}
              >
                <QRCodeSVG
                  value={qrPayloadJson}
                  size={168}
                  bgColor="#FFFFFF"
                  fgColor="#09090B"
                  level="M"
                  includeMargin={false}
                />
              </div>
            ) : (
              <p className="text-xs text-[#A1A1AA] text-center py-6">
                {t.pairing.qrUnavailable}
              </p>
            )}
            <div className="text-center space-y-1 w-full">
              <p className="text-xs font-medium text-[#FAFAFA]">{t.pairing.qrHint}</p>
              {activeCode && (
                <p className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                  {t.pairing.sessionCodeLabel} {activeCode}
                </p>
              )}
              {canShowQr && (
                <p className="text-[10px] font-mono text-[#71717A] truncate bg-[#121216] border border-zinc-800/80 rounded-lg px-2.5 py-1">
                  {qrPayloadJson}
                </p>
              )}
            </div>
          </div>
        )}

        {mode === 'scan' && (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800 p-4 space-y-3">
            <QrCodeScanner
              active={isOpen && mode === 'scan'}
              onResult={handleScanResult}
              onError={(message) => setScanError(message)}
            />
            <p className="text-xs text-[#A1A1AA] text-center">
              {device
                ? fmt(t.pairing.scanActiveDesc, {name: device.name})
                : t.pairing.scanIdleDesc}
            </p>
            {scanError && <p className="text-[11px] text-red-300 text-center">{scanError}</p>}
          </div>
        )}

        {device ? (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => onReject(device)}
              className="h-11 rounded-xl bg-[#1A1A22] hover:bg-[#24242F] border border-zinc-700/80 text-sm font-medium text-[#D4D4D8] hover:text-white transition-colors cursor-pointer"
            >
              {t.pairing.reject}
            </button>
            <button
              type="button"
              disabled={!activeCode}
              onClick={() => onAccept(device)}
              className="h-11 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all cursor-pointer neon-glow-accent disabled:opacity-50 disabled:cursor-not-allowed"
              style={{backgroundColor: 'var(--accent-color)'}}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t.pairing.accept}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-[#1A1A22] hover:bg-[#24242F] border border-zinc-700/80 text-sm font-medium text-[#FAFAFA] transition-colors cursor-pointer"
          >
            {t.common.close}
          </button>
        )}
      </div>
    </div>
  );
}
