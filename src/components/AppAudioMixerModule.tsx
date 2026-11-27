import {RefreshCw, SlidersHorizontal, Volume2, VolumeX} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {useI18n} from '../i18n';
import type {AudioStreamInfo} from '../types/connect';

interface AppAudioMixerModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  onLoad: () => Promise<{streams: AudioStreamInfo[]; error?: string}>;
  onSetStream: (
    index: number,
    changes: {volume?: number; muted?: boolean}
  ) => Promise<{ok: boolean; error?: string}>;
}

export function AppAudioMixerModule({
  deviceName,
  isConnected,
  onLoad,
  onSetStream,
}: AppAudioMixerModuleProps) {
  const {t, fmt} = useI18n();
  const [streams, setStreams] = useState<AudioStreamInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Record<number, number>>({});

  const load = useCallback(async () => {
    if (!isConnected) return;
    setLoading(true);
    try {
      const result = await onLoad();
      setStreams(result.streams ?? []);
      setError(result.error ?? '');
    } finally {
      setLoading(false);
    }
  }, [isConnected, onLoad]);

  useEffect(() => {
    if (isConnected) void load();
    else {
      setStreams([]);
      setError('');
    }
  }, [isConnected, load]);

  const applyVolume = async (stream: AudioStreamInfo, volume: number) => {
    setStreams((previous) =>
      previous.map((entry) => (entry.index === stream.index ? {...entry, volume} : entry))
    );
    setPending((previous) => ({...previous, [stream.index]: (previous[stream.index] ?? 0) + 1}));
    try {
      const result = await onSetStream(stream.index, {volume});
      if (!result.ok) setError(result.error || t.appAudioMixer.unavailable);
      else setError('');
    } finally {
      setPending((previous) => {
        const next = {...previous};
        const remaining = (next[stream.index] ?? 1) - 1;
        if (remaining <= 0) delete next[stream.index];
        else next[stream.index] = remaining;
        return next;
      });
    }
  };

  const toggleMute = async (stream: AudioStreamInfo) => {
    const muted = !stream.muted;
    setStreams((previous) =>
      previous.map((entry) => (entry.index === stream.index ? {...entry, muted} : entry))
    );
    const result = await onSetStream(stream.index, {muted});
    if (!result.ok) {
      setError(result.error || t.appAudioMixer.unavailable);
      setStreams((previous) =>
        previous.map((entry) =>
          entry.index === stream.index ? {...entry, muted: stream.muted} : entry
        )
      );
    }
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
              border: '1px solid rgba(var(--accent-rgb), 0.35)',
            }}
          >
            <SlidersHorizontal className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
              {t.appAudioMixer.title}
            </h3>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              {isConnected && deviceName
                ? fmt(t.appAudioMixer.subtitle, {name: deviceName})
                : t.appAudioMixer.disconnected}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={!isConnected || loading}
          aria-label={t.appAudioMixer.refresh}
          className="w-9 h-9 rounded-xl bg-[#1A1A22] hover:bg-[#23232E] border border-zinc-700/80 text-[#D4D4D8] flex items-center justify-center cursor-pointer disabled:opacity-40"
        >
          <RefreshCw
            className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
            style={{color: 'var(--accent-color)'}}
          />
        </button>
      </header>

      {error && (
        <div className="rounded-xl px-3 py-2 text-[11px] border bg-amber-500/10 border-amber-500/30 text-amber-200">
          {fmt(t.appAudioMixer.unavailable, {error})}
        </div>
      )}

      <div className="space-y-2 max-h-72 overflow-y-auto">
        {!isConnected ? (
          <p className="text-[11px] text-[#71717A] text-center py-6">{t.appAudioMixer.disconnectedHint}</p>
        ) : streams.length === 0 ? (
          <p className="text-[11px] text-[#71717A] text-center py-6">
            {loading ? t.appAudioMixer.loading : t.appAudioMixer.empty}
          </p>
        ) : (
          streams.map((stream) => (
            <div
              key={stream.index}
              className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#FAFAFA] truncate">
                    {stream.app || t.appAudioMixer.unknownApp}
                  </p>
                  <p className="text-[10px] text-[#71717A] truncate">
                    {stream.media || `#${stream.index}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleMute(stream)}
                  aria-pressed={stream.muted}
                  aria-label={
                    stream.muted ? t.appAudioMixer.unmute : t.appAudioMixer.mute
                  }
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                    stream.muted
                      ? 'bg-red-500/15 border-red-500/40 text-red-300'
                      : 'bg-[#1A1A22] border-zinc-700/80 text-[#D4D4D8]'
                  }`}
                >
                  {stream.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={stream.muted ? 0 : stream.volume}
                  onChange={(event) => void applyVolume(stream, Number(event.target.value))}
                  aria-label={`${t.appAudioMixer.volume} ${stream.app}`}
                  className="flex-1 accent-[var(--accent-color)] cursor-pointer"
                />
                <span className="text-[10px] font-mono text-[#A1A1AA] tabular-nums w-9 text-right">
                  {pending[stream.index] ? '···' : `${stream.muted ? 0 : stream.volume}%`}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
