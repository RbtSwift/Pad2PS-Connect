import {Check, ClipboardCopy, ClipboardPaste, RefreshCw} from 'lucide-react';
import {useState} from 'react';
import {useI18n} from '../i18n';

interface ClipboardModuleProps {
  deviceName: string | null;
  clipboardText: string;
  autoSync: boolean;
  onToggleAutoSync: () => void;
  onCopyText: (text: string) => void;
  onPushClipboard: (text: string) => void;
}

export function ClipboardModule({
  deviceName,
  clipboardText,
  autoSync,
  onToggleAutoSync,
  onCopyText,
  onPushClipboard,
}: ClipboardModuleProps) {
  const {t, fmt} = useI18n();
  const [draftText, setDraftText] = useState('');
  const [justCopied, setJustCopied] = useState(false);

  const hasContent = Boolean(clipboardText.trim());

  const handleCopy = () => {
    if (!hasContent) return;
    onCopyText(clipboardText);
    setJustCopied(true);
    window.setTimeout(() => setJustCopied(false), 1600);
  };

  const handlePush = (e: React.FormEvent) => {
    e.preventDefault();
    const value = draftText.trim() || clipboardText.trim();
    if (!value) return;
    onPushClipboard(value);
    setDraftText('');
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#FAFAFA]">
            {t.clipboard.title}
          </h3>
          <p className="text-xs text-[#A1A1AA] truncate">
            {deviceName
              ? fmt(t.clipboard.subtitleConnected, {name: deviceName})
              : t.clipboard.subtitleIdle}
          </p>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
          <span className="text-xs text-[#A1A1AA]">{t.clipboard.autoSync}</span>
          <button
            type="button"
            role="switch"
            aria-checked={autoSync}
            aria-label={t.clipboard.autoSyncAria}
            onClick={onToggleAutoSync}
            className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer ${
              autoSync ? '' : 'bg-zinc-700'
            }`}
            style={autoSync ? {backgroundColor: 'var(--accent-color)'} : undefined}
          >
            <span
              className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                autoSync ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </label>
      </div>

      {/* Latest Synced Item */}
      <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-[11px] text-[#71717A]">
          <span>{t.clipboard.lastSynced}</span>
          <span className={`font-mono ${hasContent ? 'text-emerald-400' : 'text-[#71717A]'}`}>
            {hasContent ? t.clipboard.syncedNow : t.clipboard.standby}
          </span>
        </div>

        {hasContent ? (
          <p className="font-mono text-xs text-[#FAFAFA] break-all leading-relaxed select-all bg-[#121216] rounded-lg p-2.5 border border-zinc-800/70">
            {clipboardText}
          </p>
        ) : (
          <p className="text-xs text-[#71717A] italic bg-[#121216] rounded-lg p-2.5 border border-zinc-800/70">
            {t.clipboard.empty}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!hasContent}
            className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] disabled:opacity-45 border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {justCopied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-400">{t.clipboard.copied}</span>
              </>
            ) : (
              <>
                <ClipboardCopy className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
                <span>{t.clipboard.copy}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => hasContent && onPushClipboard(clipboardText)}
            disabled={!hasContent}
            className="h-10 px-3.5 rounded-xl disabled:opacity-45 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'rgba(var(--accent-rgb), 0.2)',
              border: '1px solid rgba(var(--accent-rgb), 0.45)',
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
            <span>{t.clipboard.pushNow}</span>
          </button>
        </div>
      </div>

      {/* Quick Push New Text */}
      <form onSubmit={handlePush} className="flex items-center gap-2">
        <input
          type="text"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          placeholder={t.clipboard.inputPlaceholder}
          aria-label={t.clipboard.inputAria}
          className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
        />
        <button
          type="submit"
          disabled={!draftText.trim()}
          className="h-10 px-3.5 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] disabled:opacity-45 border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:cursor-not-allowed"
        >
          <ClipboardPaste className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
          <span>{t.common.send}</span>
        </button>
      </form>
    </section>
  );
}
