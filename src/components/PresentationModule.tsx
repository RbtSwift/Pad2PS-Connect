import {ChevronLeft, ChevronRight, Crosshair, Presentation} from 'lucide-react';
import {useRef, useState} from 'react';
import {useI18n} from '../i18n';

interface PresentationModuleProps {
  onSlideChange: (slideNumber: number) => void;
}

export function PresentationModule({onSlideChange}: PresentationModuleProps) {
  const {t, fmt} = useI18n();
  const [currentSlide, setCurrentSlide] = useState(1);
  const [laserEnabled, setLaserEnabled] = useState(true);
  const [laserPos, setLaserPos] = useState<{x: number; y: number} | null>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);

  const goToSlide = (next: number) => {
    const clamped = Math.max(1, next);
    setCurrentSlide(clamped);
    onSlideChange(clamped);
  };

  const handleLaserMove = (clientX: number, clientY: number) => {
    if (!laserEnabled) return;
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(8, Math.min(rect.width - 8, clientX - rect.left));
    const y = Math.max(8, Math.min(rect.height - 8, clientY - rect.top));
    setLaserPos({x, y});
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#FAFAFA]">
            {t.presentation.title}
          </h3>
          <p className="text-xs text-[#A1A1AA] truncate">{t.presentation.subtitle}</p>
        </div>

        <span className="font-mono text-xs text-[#FAFAFA] bg-[#0B0B0F] border border-zinc-800 rounded-lg px-2.5 py-1 tabular-nums shrink-0">
          {fmt(t.presentation.slideLabel, {num: String(currentSlide).padStart(2, '0')})}
        </span>
      </div>

      {/* Big Previous / Next Controls */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => goToSlide(currentSlide - 1)}
          disabled={currentSlide <= 1}
          className="h-16 rounded-xl bg-[#181820] hover:bg-[#22222C] active:scale-[0.98] disabled:opacity-40 border border-zinc-700/80 text-sm font-semibold text-[#FAFAFA] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>{t.presentation.prevSlide}</span>
        </button>

        <button
          type="button"
          onClick={() => goToSlide(currentSlide + 1)}
          className="h-16 rounded-xl active:scale-[0.98] text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-all cursor-pointer neon-glow-accent"
          style={{backgroundColor: 'var(--accent-color)'}}
        >
          <span>{t.presentation.nextSlide}</span>
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Laser Pointer Interactive Surface */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#D4D4D8] inline-flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5 text-red-400" />
            <span>{t.presentation.laserPointer}</span>
          </span>

          <button
            type="button"
            role="switch"
            aria-checked={laserEnabled}
            aria-label={t.presentation.laserAria}
            onClick={() => {
              setLaserEnabled((prev) => !prev);
              setLaserPos(null);
            }}
            className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer ${
              laserEnabled ? '' : 'bg-zinc-700'
            }`}
            style={laserEnabled ? {backgroundColor: 'var(--accent-color)'} : undefined}
          >
            <span
              className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                laserEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div
          ref={surfaceRef}
          onPointerMove={(e) => handleLaserMove(e.clientX, e.clientY)}
          onPointerLeave={() => setLaserPos(null)}
          className={`relative h-32 rounded-xl bg-[#0B0B0F] border overflow-hidden select-none touch-none flex flex-col items-center justify-center gap-1.5 transition-colors ${
            laserEnabled
              ? 'border-red-500/35 cursor-none'
              : 'border-zinc-800 opacity-60 cursor-not-allowed'
          }`}
        >
          <Presentation className="w-5 h-5 text-[#71717A]" />
          <p className="text-xs text-[#A1A1AA]">
            {laserEnabled ? t.presentation.laserHint : t.presentation.laserDisabled}
          </p>

          {laserEnabled && laserPos && (
            <div
              className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none"
              style={{
                left: laserPos.x,
                top: laserPos.y,
                backgroundColor: '#EF4444',
                boxShadow: '0 0 14px 4px rgba(239, 68, 68, 0.9), 0 0 4px #FFFFFF',
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
