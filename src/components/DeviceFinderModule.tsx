import {Flashlight, FlashlightOff, MessageSquareWarning, Siren, Sparkles} from 'lucide-react';
import {useState} from 'react';
import {useI18n} from '../i18n';

interface DeviceFinderModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  onTorch: (on: boolean, blink: boolean, durationMs?: number) => Promise<{ok: boolean; error?: string}>;
  onAlert: (message: string, durationMs?: number) => Promise<{ok: boolean; error?: string}>;
}

export function DeviceFinderModule({
  deviceName,
  isConnected,
  onTorch,
  onAlert,
}: DeviceFinderModuleProps) {
  const {t, fmt} = useI18n();
  const [message, setMessage] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ok: boolean; text: string} | null>(null);

  const runTorch = async (next: boolean, blink = false) => {
    setBusy(true);
    try {
      const result = await onTorch(next, blink, blink ? 15_000 : undefined);
      setNotice({
        ok: result.ok,
        text: result.ok
          ? blink
            ? t.deviceFinder.blinking
            : next
            ? t.deviceFinder.torchOnNotice
            : t.deviceFinder.torchOffNotice
          : result.error || t.deviceFinder.torchUnavailable,
      });
      if (result.ok && !blink) setTorchOn(next);
    } finally {
      setBusy(false);
    }
  };

  const runAlert = async () => {
    setBusy(true);
    try {
      const text = message.trim() || t.deviceFinder.messageDefault;
      const result = await onAlert(text, 30_000);
      setNotice({
        ok: result.ok,
        text: result.ok
          ? fmt(t.deviceFinder.alertSent, {name: deviceName ?? t.common.unknownTarget})
          : result.error || t.deviceFinder.alertFailed,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
      <header className="flex items-center gap-2.5 min-w-0">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
            border: '1px solid rgba(var(--accent-rgb), 0.35)',
          }}
        >
          <Siren className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
        </div>
        <div className="min-w-0">
          <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
            {t.deviceFinder.title}
          </h3>
          <p className="text-[11px] text-[#A1A1AA] truncate">
            {isConnected && deviceName
              ? fmt(t.deviceFinder.subtitle, {name: deviceName})
              : t.deviceFinder.disconnected}
          </p>
        </div>
      </header>

      {notice && (
        <div
          className={`rounded-xl px-3 py-2 text-[11px] border ${
            notice.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 space-y-2">
        <p className="text-[11px] font-semibold text-[#FAFAFA] flex items-center gap-1.5">
          <Flashlight className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
          <span>{t.deviceFinder.torchTitle}</span>
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!isConnected || busy}
            onClick={() => void runTorch(true)}
            aria-pressed={torchOn}
            className="h-10 rounded-xl bg-[#121216] hover:bg-[#1B1B24] border border-zinc-800 text-[11px] font-medium text-[#FAFAFA] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Flashlight className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
            <span>{t.deviceFinder.on}</span>
          </button>
          <button
            type="button"
            disabled={!isConnected || busy}
            onClick={() => void runTorch(false)}
            className="h-10 rounded-xl bg-[#121216] hover:bg-[#1B1B24] border border-zinc-800 text-[11px] font-medium text-[#D4D4D8] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <FlashlightOff className="w-3.5 h-3.5" />
            <span>{t.deviceFinder.off}</span>
          </button>
          <button
            type="button"
            disabled={!isConnected || busy}
            onClick={() => void runTorch(true, true)}
            className="h-10 rounded-xl bg-[#121216] hover:bg-[#1B1B24] border border-zinc-800 text-[11px] font-medium text-[#D4D4D8] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Sparkles className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
            <span>{t.deviceFinder.blink}</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 space-y-2">
        <p className="text-[11px] font-semibold text-[#FAFAFA] flex items-center gap-1.5">
          <MessageSquareWarning className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
          <span>{t.deviceFinder.alertTitle}</span>
        </p>
        <input
          type="text"
          value={message}
          maxLength={120}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={t.deviceFinder.messagePlaceholder}
          className="w-full h-9 px-3 rounded-xl bg-[#121216] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
        />
        <div className="flex flex-wrap gap-1.5">
          {[t.deviceFinder.presetLost, t.deviceFinder.presetHere, t.deviceFinder.presetCall].map(
            (preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMessage(preset)}
                className="h-7 px-2.5 rounded-lg bg-[#16161E] border border-zinc-800 text-[10px] text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                {preset}
              </button>
            )
          )}
        </div>
        <button
          type="button"
          disabled={!isConnected || busy}
          onClick={() => void runAlert()}
          className="w-full h-10 rounded-xl text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
          style={{backgroundColor: 'var(--accent-color)'}}
        >
          {t.deviceFinder.sendAlert}
        </button>
        <p className="text-[10px] text-[#71717A] leading-relaxed">{t.deviceFinder.alertHint}</p>
      </div>
    </section>
  );
}
