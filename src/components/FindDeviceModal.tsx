import {BellRing, Square, Volume2} from 'lucide-react';
import {useEffect} from 'react';
import {useI18n} from '../i18n';
import type {Device} from '../types/connect';

interface FindDeviceModalProps {
  device: Device | null;
  onStop: () => void;
}

export function FindDeviceModal({device, onStop}: FindDeviceModalProps) {
  const {t, fmt} = useI18n();

  useEffect(() => {
    if (!device) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onStop();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // Subtle synthesized radar chime using Web Audio API while modal is active
    let audioCtx: AudioContext | null = null;
    let intervalId: number | null = null;

    const triggerBeep = () => {
      try {
        if (!audioCtx) {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
          audioCtx = new AudioCtx();
        }
        if (audioCtx.state === 'suspended') {
          void audioCtx.resume();
        }
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.14);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      } catch {
        // Ignore if browser blocks audio playback before gesture
      }
    };

    triggerBeep();
    intervalId = window.setInterval(triggerBeep, 1100);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      if (audioCtx) {
        void audioCtx.close().catch(() => undefined);
      }
    };
  }, [device, onStop]);

  if (!device) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="find-device-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#121216] border p-6 sm:p-7 text-center shadow-[0_24px_64px_rgba(0,0,0,0.92)] space-y-6"
        style={{
          borderColor: 'rgba(var(--accent-rgb), 0.5)',
          boxShadow: '0 0 42px rgba(var(--accent-rgb), 0.25)',
        }}
      >
        <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
          <span
            className="absolute inset-0 rounded-full animate-ping opacity-30"
            style={{backgroundColor: 'var(--accent-color)'}}
          />
          <span
            className="absolute inset-2 rounded-full animate-pulse opacity-25"
            style={{backgroundColor: 'var(--accent-color)'}}
          />
          <div
            className="relative w-16 h-16 rounded-full flex items-center justify-center border"
            style={{
              backgroundColor: 'rgba(var(--accent-rgb), 0.18)',
              borderColor: 'var(--accent-color)',
            }}
          >
            <BellRing className="w-8 h-8 text-white" />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400 inline-flex items-center justify-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5" />
            <span>{t.findDevice.activeSignal}</span>
          </p>
          <h3 id="find-device-title" className="font-display font-bold text-xl text-[#FAFAFA]">
            {fmt(t.findDevice.ringingOn, {name: device.name})}
          </h3>
          <p className="text-sm text-[#A1A1AA]">
            {t.findDevice.alertDescPrefix}{' '}
            <span className="font-mono text-[#D4D4D8]">{device.ip}</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={onStop}
          className="w-full h-14 rounded-2xl bg-red-600 hover:bg-red-500 active:scale-[0.99] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2.5 shadow-[0_0_24px_rgba(239,68,68,0.45)] transition-all cursor-pointer"
        >
          <Square className="w-5 h-5 fill-current" />
          <span>{t.findDevice.stopAlarm}</span>
        </button>
      </div>
    </div>
  );
}
