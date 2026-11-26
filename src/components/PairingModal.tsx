import {Camera, CheckCircle2, KeyRound, QrCode, ShieldCheck, X} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import type {Device, HostMachineInfo} from '../types/connect';

export type PairingModalMode = 'code' | 'qr' | 'scan';

interface PairingModalProps {
  isOpen: boolean;
  device: Device | null;
  hostInfo: HostMachineInfo;
  sessionCode: string;
  initialMode?: PairingModalMode;
  canScanQr?: boolean;
  onAccept: (device: Device) => void;
  onReject: (device: Device) => void;
  onClose: () => void;
}

const QR_SIZE = 21;

function isFinderCell(r: number, c: number): boolean {
  const inTopLeft = r < 7 && c < 7;
  const inTopRight = r < 7 && c >= QR_SIZE - 7;
  const inBottomLeft = r >= QR_SIZE - 7 && c < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function isFinderFilled(r: number, c: number): boolean {
  const lr = r < 7 ? r : r - (QR_SIZE - 7);
  const lc = c < 7 ? c : c - (QR_SIZE - 7);
  if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
  if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
  return false;
}

function buildQrMatrix(seedText: string): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const matrix: boolean[][] = [];
  for (let r = 0; r < QR_SIZE; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < QR_SIZE; c++) {
      if (isFinderCell(r, c)) {
        row.push(isFinderFilled(r, c));
      } else if (
        (r === 7 && (c < 8 || c >= QR_SIZE - 8)) ||
        (c === 7 && (r < 8 || r >= QR_SIZE - 8))
      ) {
        row.push(false);
      } else if (r === 6 || c === 6) {
        row.push((r + c) % 2 === 0);
      } else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        row.push((hash >>> 28) % 2 === 0);
      }
    }
    matrix.push(row);
  }
  return matrix;
}

export function PairingModal({
  isOpen,
  device,
  hostInfo,
  sessionCode,
  initialMode = 'code',
  canScanQr = false,
  onAccept,
  onReject,
  onClose,
}: PairingModalProps) {
  const [mode, setMode] = useState<PairingModalMode>(initialMode);

  useEffect(() => {
    setMode(initialMode);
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

  const activeCode = device?.pairingCode ?? sessionCode;
  const activeTitle = device?.name ?? hostInfo.hostname;
  const activeSubtitle = device?.os ?? `${hostInfo.platformLabel} · Sessão Local`;
  const activeIp = device?.ip ?? hostInfo.localIpLabel;

  const qrMatrix = useMemo(() => {
    return buildQrMatrix(`${device?.id ?? 'local'}-${activeIp}-${activeCode}`);
  }, [device?.id, activeIp, activeCode]);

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
                Pareamento Seguro LAN
              </h3>
              <p className="text-xs text-[#A1A1AA]">
                {device
                  ? 'Confirme se o código coincide no outro dispositivo'
                  : 'Use o QR Code ou o código da sessão na mesma rede Wi-Fi'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="w-9 h-9 rounded-lg bg-[#1A1A22] hover:bg-[#24242F] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Método de pareamento"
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
            <span>Código 6 Dígitos</span>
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
            <span>QR Code</span>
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
              <span>Escanear</span>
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
              Código de Verificação (6 dígitos)
            </p>
            <p
              className="font-mono font-bold text-3xl sm:text-4xl tracking-[0.22em] tabular-nums neon-text-accent"
              style={{color: '#FAFAFA'}}
            >
              {activeCode}
            </p>
            <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-center gap-2 text-[11px] text-[#A1A1AA]">
              <KeyRound className="w-3.5 h-3.5 shrink-0" style={{color: 'var(--accent-color)'}} />
              <span className="font-mono truncate">
                {device
                  ? `SHA-256: ${device.fingerprint}`
                  : 'Aguardando solicitação do outro aparelho na rede local'}
              </span>
            </div>
          </div>
        )}

        {mode === 'qr' && (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800 p-4 flex flex-col items-center gap-3">
            <div className="p-3 rounded-xl bg-white shadow-inner">
              <svg
                viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`}
                className="w-40 h-40"
                role="img"
                aria-label="QR Code de pareamento local"
              >
                {qrMatrix.map((row, rIdx) =>
                  row.map((filled, cIdx) =>
                    filled ? (
                      <rect
                        key={`${rIdx}-${cIdx}`}
                        x={cIdx}
                        y={rIdx}
                        width={0.92}
                        height={0.92}
                        rx={0.18}
                        fill="#09090B"
                      />
                    ) : null
                  )
                )}
              </svg>
            </div>
            <div className="text-center space-y-0.5">
              <p className="text-xs font-medium text-[#FAFAFA]">
                Aponte a câmera do outro dispositivo para parear
              </p>
              <p className="text-[11px] font-mono text-[#71717A] tabular-nums">
                Código da sessão: {activeCode}
              </p>
            </div>
          </div>
        )}

        {mode === 'scan' && (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800 p-4 flex flex-col items-center gap-3">
            <div
              className="relative w-44 h-44 rounded-2xl bg-[#121218] border-2 overflow-hidden flex items-center justify-center"
              style={{
                borderColor: 'rgba(var(--accent-rgb), 0.65)',
              }}
            >
              <QrCode className="w-16 h-16 text-zinc-600" />
              <div
                className="absolute left-2 right-2 h-0.5 animate-pulse"
                style={{
                  top: '48%',
                  backgroundColor: 'var(--accent-color)',
                  boxShadow: '0 0 14px 3px rgba(var(--accent-rgb), 0.9)',
                }}
              />
            </div>
            <p className="text-xs text-[#A1A1AA] text-center">
              {device
                ? `Lendo QR Code para ${device.name}...`
                : 'Aguardando câmera / leitor nativo no aplicativo Android (Capacitor).'}
            </p>
          </div>
        )}

        {device ? (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => onReject(device)}
              className="h-11 rounded-xl bg-[#1A1A22] hover:bg-[#24242E] border border-zinc-700/80 text-sm font-medium text-[#D4D4D8] hover:text-white transition-colors cursor-pointer"
            >
              Recusar
            </button>
            <button
              type="button"
              onClick={() => onAccept(device)}
              className="h-11 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all cursor-pointer neon-glow-accent"
              style={{backgroundColor: 'var(--accent-color)'}}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Aceitar Pareamento</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-[#1A1A22] hover:bg-[#24242E] border border-zinc-700/80 text-sm font-medium text-[#FAFAFA] transition-colors cursor-pointer"
          >
            Fechar
          </button>
        )}
      </div>
    </div>
  );
}
