import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Gamepad2,
  Square,
  Triangle,
  X,
} from 'lucide-react';
import {useRef, useState} from 'react';
import {useI18n} from '../i18n';

interface VirtualGamepadProps {
  targetDeviceName: string;
  onButtonPress?: (label: string) => void;
}

interface AnalogStickProps {
  label: string;
  ariaLabel: string;
  onMove: (x: number, y: number) => void;
}

function AnalogStick({label, ariaLabel, onMove}: AnalogStickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({x: 0, y: 0});
  const [dragging, setDragging] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = rect.width * 0.34;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setOffset({x: dx, y: dy});
    onMove(Number((dx / maxRadius).toFixed(2)), Number((dy / maxRadius).toFixed(2)));
  };

  const resetStick = () => {
    setDragging(false);
    setOffset({x: 0, y: 0});
    onMove(0, 0);
  };

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (dragging) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        aria-label={ariaLabel}
        className="relative w-20 h-20 rounded-full bg-[#0B0B0F] border border-zinc-700/90 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
      >
        <div
          className="w-10 h-10 rounded-full border-2 transition-transform duration-75"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px)`,
            backgroundColor: dragging ? 'rgba(var(--accent-rgb), 0.32)' : '#1C1C26',
            borderColor: dragging ? 'var(--accent-color)' : '#52525B',
            boxShadow: dragging ? '0 0 14px rgba(var(--accent-rgb), 0.65)' : undefined,
          }}
        />
      </div>
      <span className="text-[10px] font-mono text-[#71717A]">{label}</span>
    </div>
  );
}

export function VirtualGamepad({targetDeviceName, onButtonPress}: VirtualGamepadProps) {
  const {t, fmt} = useI18n();
  const [activeBtn, setActiveBtn] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<string | null>(null);

  const triggerButton = (btn: string) => {
    setActiveBtn(btn);
    setTelemetry(fmt(t.gamepad.buttonSent, {btn, name: targetDeviceName}));
    onButtonPress?.(btn);
    window.setTimeout(() => {
      setActiveBtn((prev) => (prev === btn ? null : prev));
    }, 180);
  };

  return (
    <div className="space-y-4 select-none">
      {/* Telemetry Strip */}
      <div className="rounded-xl bg-[#0B0B0F] border border-zinc-800/90 px-3 py-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D4D4D8] truncate">
          <Gamepad2 className="w-3.5 h-3.5 shrink-0" style={{color: 'var(--accent-color)'}} />
          <span className="truncate">{telemetry ?? t.gamepad.standbyTelemetry}</span>
        </span>
        <span className="text-[10px] font-mono text-emerald-400 shrink-0 tabular-nums">
          {t.gamepad.xInputBadge}
        </span>
      </div>

      {/* Shoulder Triggers L1 / R1 + Select / Start */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onPointerDown={() => triggerButton('L1')}
          className={`flex-1 h-11 rounded-xl border font-mono text-xs font-bold transition-all cursor-pointer ${
            activeBtn === 'L1'
              ? 'text-white neon-glow-accent scale-95'
              : 'bg-[#171720] border-zinc-700 text-[#FAFAFA]'
          }`}
          style={
            activeBtn === 'L1'
              ? {backgroundColor: 'var(--accent-color)', borderColor: 'var(--accent-color)'}
              : undefined
          }
        >
          L1
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onPointerDown={() => triggerButton('SELECT')}
            className="h-8 px-2.5 rounded-lg bg-[#0B0B0F] border border-zinc-800 text-[10px] font-mono text-[#A1A1AA] active:text-white cursor-pointer"
          >
            SELECT
          </button>
          <button
            type="button"
            onPointerDown={() => triggerButton('START')}
            className="h-8 px-2.5 rounded-lg bg-[#0B0B0F] border border-zinc-800 text-[10px] font-mono text-[#A1A1AA] active:text-white cursor-pointer"
          >
            START
          </button>
        </div>

        <button
          type="button"
          onPointerDown={() => triggerButton('R1')}
          className={`flex-1 h-11 rounded-xl border font-mono text-xs font-bold transition-all cursor-pointer ${
            activeBtn === 'R1'
              ? 'text-white neon-glow-accent scale-95'
              : 'bg-[#171720] border-zinc-700 text-[#FAFAFA]'
          }`}
          style={
            activeBtn === 'R1'
              ? {backgroundColor: 'var(--accent-color)', borderColor: 'var(--accent-color)'}
              : undefined
          }
        >
          R1
        </button>
      </div>

      {/* Main D-Pad + PS Action Cluster */}
      <div className="grid grid-cols-2 gap-3 items-center py-1">
        {/* Left: D-Pad */}
        <div className="flex items-center justify-center">
          <div className="grid grid-cols-3 grid-rows-3 gap-1 w-32 h-32">
            <div />
            <button
              type="button"
              aria-label={t.gamepad.upAria}
              onPointerDown={() => triggerButton(t.gamepad.up)}
              className="rounded-lg bg-[#16161E] active:scale-90 border border-zinc-700/80 flex items-center justify-center text-[#FAFAFA] cursor-pointer"
            >
              <ChevronUp className="w-5 h-5" />
            </button>
            <div />

            <button
              type="button"
              aria-label={t.gamepad.leftAria}
              onPointerDown={() => triggerButton(t.gamepad.left)}
              className="rounded-lg bg-[#16161E] active:scale-90 border border-zinc-700/80 flex items-center justify-center text-[#FAFAFA] cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="rounded-lg bg-[#0B0B0F] border border-zinc-800/70" />
            <button
              type="button"
              aria-label={t.gamepad.rightAria}
              onPointerDown={() => triggerButton(t.gamepad.right)}
              className="rounded-lg bg-[#16161E] active:scale-90 border border-zinc-700/80 flex items-center justify-center text-[#FAFAFA] cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <div />
            <button
              type="button"
              aria-label={t.gamepad.downAria}
              onPointerDown={() => triggerButton(t.gamepad.down)}
              className="rounded-lg bg-[#16161E] active:scale-90 border border-zinc-700/80 flex items-center justify-center text-[#FAFAFA] cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
            <div />
          </div>
        </div>

        {/* Right: Triangle, Circle, Cross, Square */}
        <div className="flex items-center justify-center">
          <div className="grid grid-cols-3 grid-rows-3 gap-1 w-32 h-32">
            <div />
            <button
              type="button"
              aria-label={t.gamepad.triangleAria}
              onPointerDown={() => triggerButton(t.gamepad.triangle)}
              className="rounded-full bg-[#16161E] active:scale-90 border border-emerald-500/45 flex items-center justify-center text-emerald-400 cursor-pointer"
            >
              <Triangle className="w-4 h-4" />
            </button>
            <div />

            <button
              type="button"
              aria-label={t.gamepad.squareAria}
              onPointerDown={() => triggerButton(t.gamepad.square)}
              className="rounded-full bg-[#16161E] active:scale-90 border border-pink-500/45 flex items-center justify-center text-pink-400 cursor-pointer"
            >
              <Square className="w-4 h-4" />
            </button>
            <div />
            <button
              type="button"
              aria-label={t.gamepad.circleAria}
              onPointerDown={() => triggerButton(t.gamepad.circle)}
              className="rounded-full bg-[#16161E] active:scale-90 border border-rose-500/45 flex items-center justify-center text-rose-400 cursor-pointer"
            >
              <Circle className="w-4 h-4" />
            </button>

            <div />
            <button
              type="button"
              aria-label={t.gamepad.crossAria}
              onPointerDown={() => triggerButton(t.gamepad.cross)}
              className="rounded-full bg-[#16161E] active:scale-90 border border-sky-500/45 flex items-center justify-center text-sky-400 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div />
          </div>
        </div>
      </div>

      {/* Dual Analog Sticks */}
      <div className="flex items-center justify-around pt-1 border-t border-zinc-800/80">
        <AnalogStick
          label={t.gamepad.analogL3}
          ariaLabel={fmt(t.gamepad.analogAria, {label: 'L3'})}
          onMove={(x, y) => {
            if (x !== 0 || y !== 0) {
              setTelemetry(
                fmt(t.gamepad.analogMoved, {
                  label: 'L3',
                  x: x.toFixed(2),
                  y: y.toFixed(2),
                })
              );
            }
          }}
        />
        <AnalogStick
          label={t.gamepad.analogR3}
          ariaLabel={fmt(t.gamepad.analogAria, {label: 'R3'})}
          onMove={(x, y) => {
            if (x !== 0 || y !== 0) {
              setTelemetry(
                fmt(t.gamepad.analogMoved, {
                  label: 'R3',
                  x: x.toFixed(2),
                  y: y.toFixed(2),
                })
              );
            }
          }}
        />
      </div>
    </div>
  );
}
