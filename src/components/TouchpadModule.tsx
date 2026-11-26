import {CornerDownLeft, Delete, Gamepad2, Keyboard, Mouse, MoveVertical, Send} from 'lucide-react';
import {useRef, useState} from 'react';
import {useI18n} from '../i18n';
import {VirtualGamepad} from './VirtualGamepad';

interface TouchpadModuleProps {
  targetDeviceName: string;
  allowGamepadMode?: boolean;
  onRemoteAction: (actionLabel: string) => void;
  onSendText: (text: string) => void;
}

export function TouchpadModule({
  targetDeviceName,
  allowGamepadMode = false,
  onRemoteAction,
  onSendText,
}: TouchpadModuleProps) {
  const {t, fmt} = useI18n();
  const padRef = useRef<HTMLDivElement>(null);
  const [inputMode, setInputMode] = useState<'touchpad' | 'gamepad'>('touchpad');
  const [cursorPos, setCursorPos] = useState<{x: number; y: number} | null>(null);
  const [ripple, setRipple] = useState<{x: number; y: number; key: number} | null>(null);
  const [scrollOffset, setScrollOffset] = useState(50);
  const [keyboardInput, setKeyboardInput] = useState('');
  const [lastGesture, setLastGesture] = useState<string | null>(null);

  const updatePointer = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(4, Math.min(rect.width - 4, clientX - rect.left));
    const y = Math.max(4, Math.min(rect.height - 4, clientY - rect.top));
    setCursorPos({x, y});
    setLastGesture(fmt(t.touchpad.cursorMove, {x: Math.round(x), y: Math.round(y)}));
  };

  const handlePadTap = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    setRipple({x, y, key: Date.now()});
    setLastGesture(t.touchpad.tapLeftClick);
    onRemoteAction(t.touchpad.trackpadLeftClickAction);
  };

  const handleScrollDrag = (clientY: number, currentTarget: HTMLDivElement) => {
    const rect = currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    setScrollOffset(pct);
    setLastGesture(pct < 50 ? t.touchpad.scrollUp : t.touchpad.scrollDown);
  };

  const handleSubmitKeyboard = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyboardInput.trim();
    if (!trimmed) return;
    onSendText(trimmed);
    setLastGesture(fmt(t.touchpad.textSentGesture, {text: trimmed}));
    setKeyboardInput('');
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display font-bold text-base text-[#FAFAFA]">
            {inputMode === 'gamepad' ? t.touchpad.titleGamepad : t.touchpad.titleTouchpad}
          </h3>
          <p className="text-xs text-[#A1A1AA] truncate">
            {inputMode === 'gamepad'
              ? fmt(t.touchpad.subtitleGamepad, {name: targetDeviceName})
              : fmt(t.touchpad.subtitleTouchpad, {name: targetDeviceName})}
          </p>
        </div>
        {!allowGamepadMode && (
          <span className="text-[11px] font-mono text-[#A1A1AA] truncate max-w-[170px] hidden sm:inline">
            {lastGesture ?? t.touchpad.readyGesture}
          </span>
        )}
      </div>

      {allowGamepadMode && (
        <div
          role="tablist"
          aria-label={t.touchpad.tablistAria}
          className="grid grid-cols-2 gap-1 rounded-xl bg-[#0B0B0F] border border-zinc-800 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'touchpad'}
            onClick={() => setInputMode('touchpad')}
            className={`h-9 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              inputMode === 'touchpad' ? 'bg-[#1B1B24] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
            style={
              inputMode === 'touchpad'
                ? {border: '1px solid rgba(var(--accent-rgb), 0.45)'}
                : undefined
            }
          >
            <Mouse className="w-3.5 h-3.5" />
            <span>{t.touchpad.tabTouchpad}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={inputMode === 'gamepad'}
            onClick={() => setInputMode('gamepad')}
            className={`h-9 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              inputMode === 'gamepad' ? 'bg-[#1B1B24] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
            style={
              inputMode === 'gamepad'
                ? {border: '1px solid rgba(var(--accent-rgb), 0.45)'}
                : undefined
            }
          >
            <Gamepad2 className="w-3.5 h-3.5" style={{color: 'var(--accent-color)'}} />
            <span>{t.touchpad.tabGamepad}</span>
          </button>
        </div>
      )}

      {allowGamepadMode && inputMode === 'gamepad' ? (
        <VirtualGamepad targetDeviceName={targetDeviceName} />
      ) : (
        <>
          {/* Interactive Trackpad + Scroll Strip */}
          <div className="flex items-stretch gap-2.5">
            <div
              ref={padRef}
              onPointerMove={(e) => updatePointer(e.clientX, e.clientY)}
              onPointerLeave={() => setCursorPos(null)}
              onClick={(e) => handlePadTap(e.clientX, e.clientY)}
              role="application"
              aria-label={t.touchpad.trackpadAria}
              className="relative flex-1 h-44 sm:h-48 rounded-xl bg-[#0B0B0F] border border-zinc-800 hover:border-zinc-700 overflow-hidden cursor-crosshair select-none touch-none"
              style={{
                backgroundImage:
                  'radial-gradient(circle at center, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%)',
              }}
            >
              {/* Subtle Center Guide */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none gap-1.5 text-[#71717A]">
                <Mouse className="w-5 h-5 opacity-60" />
                <span className="text-xs font-medium">{t.touchpad.trackpadHint}</span>
              </div>

              {/* Live Cursor Glow */}
              {cursorPos && (
                <div
                  className="absolute w-14 h-14 -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none transition-transform duration-75"
                  style={{
                    left: cursorPos.x,
                    top: cursorPos.y,
                    background:
                      'radial-gradient(circle, rgba(var(--accent-rgb), 0.35) 0%, rgba(var(--accent-rgb), 0) 70%)',
                  }}
                >
                  <span
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white"
                    style={{boxShadow: '0 0 10px var(--accent-color)'}}
                  />
                </div>
              )}

              {/* Tap Ripple */}
              {ripple && (
                <span
                  key={ripple.key}
                  className="absolute w-10 h-10 -translate-x-1/2 -translate-y-1/2 rounded-full border animate-ping pointer-events-none"
                  style={{
                    left: ripple.x,
                    top: ripple.y,
                    borderColor: 'var(--accent-color)',
                  }}
                />
              )}
            </div>

            {/* Vertical Scroll Strip */}
            <div
              onPointerMove={(e) => {
                if (e.buttons === 1) {
                  handleScrollDrag(e.clientY, e.currentTarget);
                }
              }}
              onClick={(e) => {
                handleScrollDrag(e.clientY, e.currentTarget);
                onRemoteAction(t.touchpad.scrollSentAction);
              }}
              onWheel={(e) => {
                const next = Math.max(8, Math.min(92, scrollOffset + (e.deltaY > 0 ? 12 : -12)));
                setScrollOffset(next);
                setLastGesture(e.deltaY > 0 ? t.touchpad.scrollDown : t.touchpad.scrollUp);
              }}
              title={t.touchpad.scrollTitle}
              aria-label={t.touchpad.scrollTitle}
              className="relative w-10 rounded-xl bg-[#0B0B0F] border border-zinc-800 hover:border-zinc-700 flex flex-col items-center justify-between py-2.5 cursor-ns-resize select-none shrink-0"
            >
              <MoveVertical className="w-3.5 h-3.5 text-[#71717A]" />
              <div
                className="w-2.5 h-8 rounded-full transition-all"
                style={{
                  backgroundColor: 'var(--accent-color)',
                  transform: `translateY(${(scrollOffset - 50) * 0.85}px)`,
                  boxShadow: '0 0 10px rgba(var(--accent-rgb), 0.6)',
                }}
              />
              <span className="text-[9px] font-mono uppercase text-[#71717A]">
                {t.touchpad.scrollLabel}
              </span>
            </div>
          </div>

          {/* Physical Mouse Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setLastGesture(t.touchpad.leftClick);
                onRemoteAction(t.touchpad.leftClick);
              }}
              className="h-11 rounded-xl bg-[#181820] hover:bg-[#22222D] active:scale-[0.98] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] transition-all cursor-pointer"
            >
              {t.touchpad.leftClick}
            </button>
            <button
              type="button"
              onClick={() => {
                setLastGesture(t.touchpad.middleClick);
                onRemoteAction(t.touchpad.middleClick);
              }}
              className="h-11 rounded-xl bg-[#181820] hover:bg-[#22222D] active:scale-[0.98] border border-zinc-700/80 text-xs font-medium text-[#D4D4D8] transition-all cursor-pointer"
            >
              {t.touchpad.middleClick}
            </button>
            <button
              type="button"
              onClick={() => {
                setLastGesture(t.touchpad.rightClick);
                onRemoteAction(t.touchpad.rightClick);
              }}
              className="h-11 rounded-xl bg-[#181820] hover:bg-[#22222D] active:scale-[0.98] border border-zinc-700/80 text-xs font-medium text-[#FAFAFA] transition-all cursor-pointer"
            >
              {t.touchpad.rightClick}
            </button>
          </div>

          {/* Virtual Remote Keyboard */}
          <div className="space-y-2 pt-1 border-t border-zinc-800/80">
            <form onSubmit={handleSubmitKeyboard} className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Keyboard className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={keyboardInput}
                  onChange={(e) => setKeyboardInput(e.target.value)}
                  placeholder={t.touchpad.keyboardPlaceholder}
                  aria-label={t.touchpad.keyboardAria}
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0B0B0F] border border-zinc-800 focus:border-zinc-600 focus:outline-none text-xs text-[#FAFAFA] placeholder:text-[#71717A]"
                />
              </div>
              <button
                type="submit"
                disabled={!keyboardInput.trim()}
                className="h-10 px-3.5 rounded-xl text-xs font-semibold text-white disabled:opacity-45 inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:cursor-not-allowed"
                style={{backgroundColor: 'var(--accent-color)'}}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.common.send}</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {label: 'Enter', icon: CornerDownLeft},
                {label: 'Backspace', icon: Delete},
                {label: 'Esc', icon: null},
                {label: 'Tab', icon: null},
                {label: 'Super', icon: null},
              ].map((keyItem) => {
                const KeyIcon = keyItem.icon;
                return (
                  <button
                    key={keyItem.label}
                    type="button"
                    onClick={() => {
                      setLastGesture(fmt(t.touchpad.keySentGesture, {key: keyItem.label}));
                      onRemoteAction(fmt(t.touchpad.keySentAction, {key: keyItem.label}));
                    }}
                    className="h-8 px-2.5 rounded-lg bg-[#0B0B0F] hover:bg-[#191922] border border-zinc-800 text-[11px] font-mono text-[#D4D4D8] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    {KeyIcon && <KeyIcon className="w-3 h-3" />}
                    <span>{keyItem.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
