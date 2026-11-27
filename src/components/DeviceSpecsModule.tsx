import {
  BatteryCharging,
  Check,
  CircuitBoard,
  Copy,
  Cpu,
  FileText,
  HardDrive,
  Layers,
  Maximize2,
  MemoryStick,
  Monitor,
  Printer,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {useI18n} from '../i18n';
import {connectService} from '../services/connectService';
import {bytesToBase64, pdfBase64} from '../services/reportExport';
import type {DeviceSpecs, ToastMessage} from '../types/connect';
import {Pad2PSConnectIcon} from './Pad2PSConnectLogo';

interface DeviceSpecsModuleProps {
  localSpecs: DeviceSpecs;
  remoteSpecs: DeviceSpecs | null;
  connectedDeviceName: string | null;
  onRefreshSpecs: (scope: 'local' | 'remote') => void;
  onNotify: (title: string, detail?: string, tone?: ToastMessage['tone']) => void;
}

interface SpecRow {
  key: string;
  label: string;
  value: string | null;
  Icon: LucideIcon;
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand inside restricted iframes
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function DeviceSpecsModule({
  localSpecs,
  remoteSpecs,
  connectedDeviceName,
  onRefreshSpecs,
  onNotify,
}: DeviceSpecsModuleProps) {
  const {locale, t, fmt} = useI18n();
  const [scope, setScope] = useState<'local' | 'remote'>('local');
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);

  const activeSpecs = scope === 'local' ? localSpecs : remoteSpecs;

  useEffect(() => {
    if (!isPdfPreviewOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPdfPreviewOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPdfPreviewOpen]);

  const placeholderText =
    scope === 'local' ? t.deviceSpecs.placeholderLocal : t.deviceSpecs.placeholderRemote;

  const specRows: SpecRow[] = useMemo(() => {
    if (!activeSpecs) return [];

    if (activeSpecs.deviceType === 'mobile') {
      const m = activeSpecs.mobile;
      return [
        {
          key: 'manufacturerAndModel',
          label: t.deviceSpecs.mobileFields.manufacturerAndModel,
          value: m?.manufacturerAndModel ?? null,
          Icon: Smartphone,
        },
        {
          key: 'androidVersion',
          label: t.deviceSpecs.mobileFields.androidVersion,
          value: m?.androidVersion ?? null,
          Icon: ShieldCheck,
        },
        {
          key: 'chipsetAndArch',
          label: t.deviceSpecs.mobileFields.chipsetAndArch,
          value: m?.chipsetAndArch ?? null,
          Icon: Cpu,
        },
        {
          key: 'memoryRam',
          label: t.deviceSpecs.mobileFields.memoryRam,
          value: m?.memoryRam ?? null,
          Icon: MemoryStick,
        },
        {
          key: 'internalStorage',
          label: t.deviceSpecs.mobileFields.internalStorage,
          value: m?.internalStorage ?? null,
          Icon: HardDrive,
        },
        {
          key: 'displayResolution',
          label: t.deviceSpecs.mobileFields.displayResolution,
          value: m?.displayResolution ?? null,
          Icon: Maximize2,
        },
        {
          key: 'batteryCapacityAndHealth',
          label: t.deviceSpecs.mobileFields.batteryCapacityAndHealth,
          value: m?.batteryCapacityAndHealth ?? null,
          Icon: BatteryCharging,
        },
      ];
    }

    const pc = activeSpecs.pc;
    return [
      {
        key: 'osAndArch',
        label: t.deviceSpecs.pcFields.osAndArch,
        value: pc?.osAndArch ?? null,
        Icon: Monitor,
      },
      {
        key: 'processor',
        label: t.deviceSpecs.pcFields.processor,
        value: pc?.processor ?? null,
        Icon: Cpu,
      },
      {
        key: 'memoryRam',
        label: t.deviceSpecs.pcFields.memoryRam,
        value: pc?.memoryRam ?? null,
        Icon: MemoryStick,
      },
      {
        key: 'graphicsGpu',
        label: t.deviceSpecs.pcFields.graphicsGpu,
        value: pc?.graphicsGpu ?? null,
        Icon: Layers,
      },
      {
        key: 'storage',
        label: t.deviceSpecs.pcFields.storage,
        value: pc?.storage ?? null,
        Icon: HardDrive,
      },
      {
        key: 'motherboardOrModel',
        label: t.deviceSpecs.pcFields.motherboardOrModel,
        value: pc?.motherboardOrModel ?? null,
        Icon: CircuitBoard,
      },
      {
        key: 'displayResolution',
        label: t.deviceSpecs.pcFields.displayResolution,
        value: pc?.displayResolution ?? null,
        Icon: Maximize2,
      },
    ];
  }, [activeSpecs, t]);

  const generatedTimestamp = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date());
    } catch {
      return new Date().toLocaleString();
    }
  }, [locale, isPdfPreviewOpen, activeSpecs]);

  const buildFormattedText = (specs: DeviceSpecs): string => {
    const platformLabel =
      specs.deviceType === 'mobile' ? t.devices.typeMobile : t.devices.typePc;
    const sourceLabel =
      specs.source === 'local'
        ? t.deviceSpecs.sourceLocalBadge
        : t.deviceSpecs.sourceRemoteBadge;

    const lines = [
      `Pad2PS Connect — ${t.deviceSpecs.exportDocTitle}`,
      '========================================',
      `${t.deviceSpecs.exportDeviceLabel}: ${specs.deviceName}`,
      `${t.deviceSpecs.exportTypeLabel}: ${platformLabel}`,
      `${t.deviceSpecs.exportSourceLabel}: ${sourceLabel}`,
      `${t.deviceSpecs.exportDateLabel}: ${generatedTimestamp}`,
      '',
      ...specRows.map((row) => `• ${row.label}: ${row.value ?? placeholderText}`),
      '',
      t.deviceSpecs.exportSignature,
    ];

    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    if (!activeSpecs) return;
    const summary = buildFormattedText(activeSpecs);
    await copyTextSafely(summary);
    setCopiedJustNow(true);
    window.setTimeout(() => setCopiedJustNow(false), 1800);
    onNotify(
      t.toasts.specsCopiedTitle,
      fmt(t.toasts.specsCopiedDetail, {name: activeSpecs.deviceName}),
      'success'
    );
  };

  const specsSlug = (specs: DeviceSpecs) =>
    specs.deviceName
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '') || 'device';

  const handleExportTxt = async () => {
    if (!activeSpecs) return;
    const content = buildFormattedText(activeSpecs);
    const filename = `pad2ps-specs-${specsSlug(activeSpecs)}.txt`;

    // Android/Desktop: grava direto em Downloads/Pad2PS-Connect (MediaStore).
    const saved = await connectService.saveReport(
      filename,
      'text/plain',
      bytesToBase64(new TextEncoder().encode(content))
    );
    if (!saved) {
      const blob = new Blob([content], {type: 'text/plain;charset=utf-8'});
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    }

    onNotify(
      t.toasts.specsTxtExportedTitle,
      fmt(t.toasts.specsTxtExportedDetail, {filename}),
      'success'
    );
  };

  /** PDF real (sem diálogo de impressão) gravado em Downloads/Pad2PS-Connect. */
  const handleExportPdf = async () => {
    if (!activeSpecs) return;
    const filename = `pad2ps-specs-${specsSlug(activeSpecs)}.pdf`;
    const saved = await connectService.saveReport(
      filename,
      'application/pdf',
      pdfBase64(buildFormattedText(activeSpecs).split('\n'))
    );
    if (!saved) {
      // Build web puro: mantém a prévia/impressão do navegador.
      setIsPdfPreviewOpen(true);
      return;
    }
    onNotify(
      t.toasts.specsTxtExportedTitle,
      fmt(t.toasts.specsTxtExportedDetail, {filename}),
      'success'
    );
  };

  const handleShare = async () => {
    if (!activeSpecs) return;
    const text = buildFormattedText(activeSpecs);
    const shareTitle = `Pad2PS Connect · ${activeSpecs.deviceName}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text,
        });
        onNotify(t.toasts.specsSharedTitle, activeSpecs.deviceName, 'success');
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    await copyTextSafely(text);
    onNotify(
      t.toasts.specsShareFallbackTitle,
      t.toasts.specsShareFallbackDetail,
      'accent'
    );
  };

  const ActiveTypeIcon = activeSpecs?.deviceType === 'mobile' ? Smartphone : Monitor;

  return (
    <>
      <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        {/* Header + Local / Remote Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base text-[#FAFAFA]">
              {t.deviceSpecs.title}
            </h3>
            <p className="text-xs text-[#A1A1AA] truncate">{t.deviceSpecs.subtitle}</p>
          </div>

          <div
            role="tablist"
            aria-label={t.deviceSpecs.scopeAria}
            className="inline-flex items-center rounded-xl bg-[#0B0B0F] border border-zinc-800 p-1 gap-1 self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'local'}
              onClick={() => setScope('local')}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                scope === 'local'
                  ? 'bg-[#1B1B24] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
              style={
                scope === 'local'
                  ? {border: '1px solid rgba(var(--accent-rgb), 0.45)'}
                  : undefined
              }
            >
              {t.deviceSpecs.tabLocal}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={scope === 'remote'}
              onClick={() => setScope('remote')}
              className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                scope === 'remote'
                  ? 'bg-[#1B1B24] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
              style={
                scope === 'remote'
                  ? {border: '1px solid rgba(var(--accent-rgb), 0.45)'}
                  : undefined
              }
            >
              {t.deviceSpecs.tabRemote}
            </button>
          </div>
        </div>

        {!activeSpecs ? (
          <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/80 p-6 text-center space-y-2.5">
            <WifiOff className="w-6 h-6 mx-auto text-[#71717A]" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#D4D4D8]">
                {t.deviceSpecs.emptyRemoteTitle}
              </p>
              <p className="text-[11px] text-[#71717A] max-w-md mx-auto leading-relaxed">
                {t.deviceSpecs.emptyRemoteDesc}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Device Identity & Native Bridge Status Strip */}
            <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
                    border: '1px solid rgba(var(--accent-rgb), 0.35)',
                  }}
                >
                  <ActiveTypeIcon
                    className="w-4 h-4"
                    style={{color: 'var(--accent-color)'}}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs font-semibold text-[#FAFAFA] truncate">
                      {activeSpecs.deviceName}
                    </p>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#16161E] border border-zinc-800 text-[#D4D4D8]">
                      {activeSpecs.deviceType === 'mobile'
                        ? t.devices.typeMobile
                        : t.devices.typePc}
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400">
                      {activeSpecs.source === 'local'
                        ? t.deviceSpecs.sourceLocalBadge
                        : t.deviceSpecs.sourceRemoteBadge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#71717A] truncate mt-0.5">
                    {activeSpecs.collectedAt
                      ? fmt(t.deviceSpecs.collectedAtPrefix, {time: activeSpecs.collectedAt})
                      : activeSpecs.source === 'local'
                      ? t.deviceSpecs.awaitingNativeLocal
                      : fmt(t.deviceSpecs.awaitingNativeRemote, {
                          name: connectedDeviceName ?? activeSpecs.deviceName,
                        })}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onRefreshSpecs(scope)}
                title={t.deviceSpecs.refreshAria}
                aria-label={t.deviceSpecs.refreshAria}
                className="w-8 h-8 rounded-lg bg-[#16161E] hover:bg-[#20202C] border border-zinc-800 text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
              </button>
            </div>

            {/* Adaptive Hardware Specification Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {specRows.map((row, idx) => {
                const RowIcon = row.Icon;
                const isLastOdd = idx === specRows.length - 1 && specRows.length % 2 === 1;
                return (
                  <div
                    key={row.key}
                    className={`rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 flex items-start gap-2.5 ${
                      isLastOdd ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#14141B] border border-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
                      <RowIcon
                        className="w-4 h-4"
                        style={{color: 'var(--accent-color)'}}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[#A1A1AA] truncate">{row.label}</p>
                      <p
                        className={`text-xs font-medium mt-0.5 break-words ${
                          row.value ? 'text-[#FAFAFA]' : 'text-[#71717A] italic'
                        }`}
                      >
                        {row.value ?? placeholderText}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 4-Button Export & Share Action Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-zinc-800/80">
              <button
                type="button"
                onClick={handleCopySummary}
                className="h-10 px-3 rounded-xl bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedJustNow ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Copy
                    className="w-3.5 h-3.5 shrink-0"
                    style={{color: 'var(--accent-color)'}}
                  />
                )}
                <span className="truncate">
                  {copiedJustNow ? t.clipboard.copied : t.deviceSpecs.actions.copySummary}
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportTxt}
                className="h-10 px-3 rounded-xl bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText
                  className="w-3.5 h-3.5 shrink-0"
                  style={{color: 'var(--accent-color)'}}
                />
                <span className="truncate">{t.deviceSpecs.actions.exportTxt}</span>
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                className="h-10 px-3 rounded-xl bg-[#181820] hover:bg-[#22222C] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer
                  className="w-3.5 h-3.5 shrink-0"
                  style={{color: 'var(--accent-color)'}}
                />
                <span className="truncate">{t.deviceSpecs.actions.exportPdf}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="h-10 px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                style={{backgroundColor: 'var(--accent-color)'}}
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.deviceSpecs.actions.share}</span>
              </button>
            </div>
          </>
        )}
      </section>

      {/* Custom Pad2PS Connect PDF / Print Preview Modal (rendered via body portal for clean @media print) */}
      {isPdfPreviewOpen &&
        activeSpecs &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id="pad2ps-print-portal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pad2ps-pdf-modal-title"
            className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
            onClick={() => setIsPdfPreviewOpen(false)}
          >
            <div
              className="w-full max-w-2xl space-y-3 my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Controls Bar (Hidden in Print / PDF output) */}
              <div className="pad2ps-no-print rounded-2xl bg-[#121216] border border-zinc-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xl">
                <div className="min-w-0">
                  <h4
                    id="pad2ps-pdf-modal-title"
                    className="font-display font-bold text-sm text-[#FAFAFA] truncate"
                  >
                    {t.deviceSpecs.pdfPreviewTitle}
                  </h4>
                  <p className="text-[11px] text-[#A1A1AA] truncate">
                    {t.deviceSpecs.pdfPreviewSubtitle}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    style={{backgroundColor: 'var(--accent-color)'}}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t.deviceSpecs.pdfPrintButton}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPdfPreviewOpen(false)}
                    aria-label={t.common.close}
                    className="w-9 h-9 rounded-xl bg-[#1A1A22] hover:bg-[#24242F] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Branded Printable Specification Sheet */}
              <article
                id="pad2ps-specs-print-sheet"
                className="rounded-2xl bg-white text-zinc-900 p-6 sm:p-8 shadow-2xl border border-zinc-200 space-y-6"
              >
                {/* Branded Header */}
                <header className="flex items-start justify-between gap-4 pb-5 border-b-2 border-zinc-200">
                  <div className="flex items-center gap-3">
                    <Pad2PSConnectIcon className="w-11 h-11 shrink-0" />
                    <div>
                      <div className="flex items-baseline gap-1.5 leading-none">
                        <span
                          className="text-xl tracking-tight text-zinc-950"
                          style={{
                            fontFamily: '"Orbitron", "Outfit", ui-sans-serif, sans-serif',
                            fontWeight: 800,
                          }}
                        >
                          Pad<span style={{color: 'var(--accent-color)'}}>2</span>PS
                        </span>
                        <span className="font-display font-bold text-sm text-zinc-700">
                          Connect
                        </span>
                      </div>
                      <p className="text-xs font-medium text-zinc-500 mt-1">
                        {t.deviceSpecs.exportDocTitle}
                      </p>
                    </div>
                  </div>

                  <div className="text-right text-xs text-zinc-600 space-y-0.5 tabular-nums">
                    <p className="font-semibold text-zinc-900">{activeSpecs.deviceName}</p>
                    <p>
                      {activeSpecs.deviceType === 'mobile'
                        ? t.devices.typeMobile
                        : t.devices.typePc}{' '}
                      ·{' '}
                      {activeSpecs.source === 'local'
                        ? t.deviceSpecs.sourceLocalBadge
                        : t.deviceSpecs.sourceRemoteBadge}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {t.deviceSpecs.exportDateLabel}: {generatedTimestamp}
                    </p>
                  </div>
                </header>

                {/* Organized Specs Table */}
                <div className="overflow-hidden rounded-xl border border-zinc-200">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-zinc-100 border-b border-zinc-200">
                        <th className="py-2.5 px-4 text-[11px] font-bold uppercase tracking-wider text-zinc-600 w-2/5">
                          {t.deviceSpecs.pdfTableHeaderSpec}
                        </th>
                        <th className="py-2.5 px-4 text-[11px] font-bold uppercase tracking-wider text-zinc-600">
                          {t.deviceSpecs.pdfTableHeaderValue}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {specRows.map((row, idx) => (
                        <tr
                          key={row.key}
                          className={idx % 2 === 0 ? 'bg-white' : 'bg-zinc-50/70'}
                        >
                          <td className="py-3 px-4 text-xs font-semibold text-zinc-800 align-top">
                            {row.label}
                          </td>
                          <td
                            className={`py-3 px-4 text-xs align-top ${
                              row.value ? 'text-zinc-900 font-medium' : 'text-zinc-400 italic'
                            }`}
                          >
                            {row.value ?? placeholderText}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Branded Footer */}
                <footer className="pt-4 border-t border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-zinc-500">
                  <span className="font-semibold text-zinc-700">
                    {t.deviceSpecs.exportSignature}
                  </span>
                  <span>{t.deviceSpecs.pdfFooterNote}</span>
                </footer>
              </article>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
