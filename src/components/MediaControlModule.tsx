import {
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {MediaTrackState} from '../types/connect';

interface MediaControlModuleProps {
  media: MediaTrackState;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeek: (positionSec: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
}

function formatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function MediaControlModule({
  media,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onSeek,
  onVolumeChange,
  onToggleMute,
}: MediaControlModuleProps) {
  const hasTrack = Boolean(media.title.trim());
  const progressPct =
    hasTrack && media.durationSec > 0
      ? Math.min(100, (media.positionSec / media.durationSec) * 100)
      : 0;

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#FAFAFA]">
            Controle Multimídia (MPRIS)
          </h3>
          <p className="text-xs text-[#A1A1AA] truncate">
            {hasTrack ? media.source : 'Aguardando player MPRIS2 compatível'}
          </p>
        </div>
        <span
          className={`text-[11px] font-medium ${
            hasTrack && media.isPlaying ? 'text-emerald-400' : 'text-[#A1A1AA]'
          }`}
        >
          {!hasTrack ? 'Em espera' : media.isPlaying ? 'Reproduzindo' : 'Pausado'}
        </span>
      </div>

      {/* Album / Now Playing Card */}
      <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 p-3.5 flex items-center gap-3.5">
        <div
          className="relative w-16 h-16 rounded-xl shrink-0 overflow-hidden border flex items-center justify-center"
          style={{
            borderColor: hasTrack ? 'rgba(var(--accent-rgb), 0.4)' : 'rgba(63, 63, 70, 0.7)',
            background: hasTrack
              ? 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.3) 0%, #14141D 55%, #09090B 100%)'
              : '#121216',
          }}
        >
          <Disc3
            className={`w-9 h-9 ${
              hasTrack ? 'text-white/90' : 'text-zinc-600'
            } ${hasTrack && media.isPlaying ? 'animate-spin' : ''}`}
            style={{animationDuration: '6s'}}
          />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#FAFAFA] truncate">
            {hasTrack ? media.title : 'Nenhuma mídia em reprodução no momento'}
          </p>
          <p className="text-xs text-[#A1A1AA] truncate mt-0.5">
            {hasTrack ? media.artist : 'Inicie um player de áudio ou vídeo no dispositivo conectado'}
          </p>

          {/* Progress Bar */}
          <div className="mt-3 space-y-1">
            <input
              type="range"
              min={0}
              max={hasTrack && media.durationSec > 0 ? media.durationSec : 100}
              value={hasTrack ? media.positionSec : 0}
              disabled={!hasTrack}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Progresso da mídia"
              className="pad2ps-slider w-full h-1.5 rounded-full disabled:opacity-45"
              style={{
                background: `linear-gradient(to right, var(--accent-color) ${progressPct}%, #27272A ${progressPct}%)`,
              }}
            />
            <div className="flex items-center justify-between text-[11px] font-mono text-[#71717A] tabular-nums">
              <span>{hasTrack ? formatDuration(media.positionSec) : '0:00'}</span>
              <span>{hasTrack ? formatDuration(media.durationSec) : '0:00'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Playback Controls + Volume */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center justify-center sm:justify-start gap-2">
          <button
            type="button"
            onClick={onPrevTrack}
            disabled={!hasTrack}
            aria-label="Faixa anterior"
            className="w-11 h-11 rounded-xl bg-[#181820] hover:bg-[#22222D] disabled:opacity-45 border border-zinc-700/80 text-[#FAFAFA] flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!hasTrack}
            aria-label={media.isPlaying ? 'Pausar mídia' : 'Reproduzir mídia'}
            className="w-12 h-11 rounded-xl text-white disabled:opacity-45 flex items-center justify-center transition-all cursor-pointer disabled:cursor-not-allowed neon-glow-accent"
            style={{backgroundColor: 'var(--accent-color)'}}
          >
            {media.isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNextTrack}
            disabled={!hasTrack}
            aria-label="Próxima faixa"
            className="w-11 h-11 rounded-xl bg-[#181820] hover:bg-[#22222D] disabled:opacity-45 border border-zinc-700/80 text-[#FAFAFA] flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* System Volume */}
        <div className="flex items-center gap-2.5 flex-1 sm:max-w-[230px] bg-[#0B0B0F] border border-zinc-800/90 rounded-xl px-3 h-11">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={media.muted ? 'Ativar som' : 'Silenciar volume'}
            className="text-[#D4D4D8] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            {media.muted || media.volume === 0 ? (
              <VolumeX className="w-4 h-4 text-red-400" />
            ) : (
              <Volume2 className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={100}
            value={media.muted ? 0 : media.volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Volume do sistema"
            className="pad2ps-slider flex-1 h-1.5 rounded-full"
            style={{
              background: `linear-gradient(to right, var(--accent-color) ${
                media.muted ? 0 : media.volume
              }%, #27272A ${media.muted ? 0 : media.volume}%)`,
            }}
          />

          <span className="w-8 text-right font-mono text-[11px] text-[#D4D4D8] tabular-nums shrink-0">
            {media.muted ? '0%' : `${media.volume}%`}
          </span>
        </div>
      </div>
    </section>
  );
}
