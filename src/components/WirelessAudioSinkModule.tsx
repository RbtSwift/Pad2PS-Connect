import {AudioLines, Pause, Play, Radio, Volume2} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {useI18n} from '../i18n';
import {connectService} from '../services/connectService';
import type {Device} from '../types/connect';

interface WirelessAudioSinkModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  device: Device | null;
}

type Quality = 'low' | 'stable';

interface AudioStatus {
  active?: boolean;
  bitrateKbps?: number;
  port?: number;
  quality?: string;
  sentBytes?: number;
  receivedBytes?: number;
  error?: string;
  hint?: string;
}

function isAndroid(): boolean {
  return Boolean(
    (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
  );
}

export function WirelessAudioSinkModule({
  deviceName,
  isConnected,
  device,
}: WirelessAudioSinkModuleProps) {
  const {t} = useI18n();
  const android = isAndroid();
  const [quality, setQuality] = useState<Quality>('low');
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState<AudioStatus>({});
  const [error, setError] = useState('');
  const [hint, setHint] = useState('');
  const timer = useRef<number | null>(null);

  const poll = useCallback(async () => {
    const next = android
      ? await connectService.audioReceiver('status')
      : await connectService.streamControl('audio-status');
    setStatus(next as AudioStatus);
    if (next.active === false && active) setActive(false);
  }, [active, android]);

  useEffect(() => {
    if (!active) {
      if (timer.current) window.clearInterval(timer.current);
      timer.current = null;
      return;
    }
    void poll();
    timer.current = window.setInterval(() => void poll(), 2000);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [active, poll]);

  const start = async () => {
    if (!device) return;
    setError('');
    setHint('');
    const bufferMs = quality === 'low' ? 60 : 240;
    const ack = await connectService.moduleAction(device, 'audio:start', {quality, port: 1717});
    if (!ack.ok) {
      setError(ack.error || t.wirelessAudioSink.startFailed);
      return;
    }
    if (android) {
      const receiver = await connectService.audioReceiver('start', {port: 1717, bufferMs});
      if (receiver.ok === false) {
        setError(String(receiver.error || t.wirelessAudioSink.startFailed));
        return;
      }
    } else {
      const local = await connectService.streamControl('audio-start', {
        host: device.ip,
        quality,
      });
      if (local.ok === false) {
        setError(String(local.error || t.wirelessAudioSink.startFailed));
        setHint(String(local.hint || ''));
        return;
      }
    }
    setActive(true);
  };

  const stop = async () => {
    if (device) await connectService.moduleAction(device, 'audio:stop', {});
    if (android) await connectService.audioReceiver('stop');
    else await connectService.streamControl('audio-stop');
    setActive(false);
    setStatus({});
  };

  return (
    <section className="accent-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
      <header className="flex items-center gap-2.5">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'rgba(var(--accent-rgb), 0.14)',
            border: '1px solid rgba(var(--accent-rgb), 0.35)',
          }}
        >
          <Volume2 className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
        </div>
        <div className="min-w-0">
          <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
            {t.wirelessAudioSink.title}
          </h3>
          <p className="text-[11px] text-[#A1A1AA] truncate">
            {isConnected && deviceName
              ? t.wirelessAudioSink.subtitle.replace('{{name}}', deviceName)
              : t.wirelessAudioSink.disconnected}
          </p>
        </div>
      </header>

      <div className="rounded-xl p-3 space-y-2.5" style={{backgroundColor: '#18181B'}}>
        <p className="text-[11px] text-[#A1A1AA]">
          {android ? t.wirelessAudioSink.androidRole : t.wirelessAudioSink.desktopRole}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-[#71717A]">{t.wirelessAudioSink.quality}</span>
          {(['low', 'stable'] as Quality[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setQuality(option)}
              className={`px-2.5 py-1 rounded-lg text-[10px] ${
                quality === option ? 'text-[#FAFAFA]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
              style={{
                backgroundColor:
                  quality === option ? 'rgba(var(--accent-rgb), 0.18)' : '#09090B',
                border:
                  quality === option
                    ? '1px solid rgba(var(--accent-rgb), 0.4)'
                    : '1px solid #27272A',
              }}
            >
              {option === 'low' ? t.wirelessAudioSink.lowLatency : t.wirelessAudioSink.stable}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={!isConnected}
          onClick={() => void (active ? stop() : start())}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold disabled:opacity-40"
          style={{
            backgroundColor: active ? 'rgba(239, 68, 68, 0.16)' : 'rgba(var(--accent-rgb), 0.18)',
            color: active ? '#FCA5A5' : 'var(--accent-color)',
            border: `1px solid ${active ? 'rgba(239, 68, 68, 0.35)' : 'rgba(var(--accent-rgb), 0.4)'}`,
          }}
        >
          {active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {active ? t.wirelessAudioSink.stop : t.wirelessAudioSink.start}
        </button>
        {active && (
          <div className="flex items-center justify-between text-[10px] text-[#71717A]">
            <span className="flex items-center gap-1.5">
              <Radio className="w-3 h-3" style={{color: 'var(--accent-color)'}} />
              {t.wirelessAudioSink.streaming}
            </span>
            <span className="font-mono">
              {status.bitrateKbps ?? 0} kbps · UDP {status.port ?? 1717}
            </span>
          </div>
        )}
        {active && (
          <div className="h-1 rounded-full overflow-hidden" style={{backgroundColor: '#27272A'}}>
            <div
              className="h-full transition-all"
              style={{
                width: `${Math.min(100, (status.bitrateKbps ?? 384) / 15)}%`,
                backgroundColor: 'var(--accent-color)',
              }}
            />
          </div>
        )}
        <p className="text-[10px] text-[#52525B] flex items-center gap-1.5">
          <AudioLines className="w-3 h-3" /> {t.wirelessAudioSink.hint}
        </p>
        {error && <p className="text-[11px] text-[#F87171]">{error}</p>}
        {hint && <p className="text-[10px] text-[#FBBF24]">{hint}</p>}
      </div>
    </section>
  );
}
