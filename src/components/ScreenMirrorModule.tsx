import {Monitor, MonitorPlay, MousePointerClick, Play, Square, Smartphone} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {useI18n} from '../i18n';
import {connectService} from '../services/connectService';
import {
  applyRemoteSignal,
  createLanPeer,
  shareLocalDescription,
  stopStream,
  useRtcSignals,
} from '../services/rtc';
import type {Device} from '../types/connect';
import type {RtcSignal} from '../services/lanProtocol';

interface ScreenMirrorModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  device: Device | null;
}

function isAndroid(): boolean {
  return Boolean(
    (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
  );
}

export function ScreenMirrorModule({deviceName, isConnected, device}: ScreenMirrorModuleProps) {
  const {t} = useI18n();
  const android = isAndroid();
  const [sources, setSources] = useState<{id: string; name: string; thumbnail: string}[]>([]);
  const [sourceId, setSourceId] = useState('');
  const [resolution, setResolution] = useState<'720p' | '1080p'>('1080p');
  const [fps, setFps] = useState<30 | 60>(60);
  const [active, setActive] = useState(false);
  const [state, setState] = useState<'idle' | 'connecting' | 'live' | 'failed'>('idle');
  const [error, setError] = useState('');
  const [pointerEnabled, setPointerEnabled] = useState(false);
  const preview = useRef<HTMLVideoElement | null>(null);
  const viewer = useRef<HTMLVideoElement | null>(null);
  const container = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);

  const ensurePeer = useCallback(() => {
    if (peerRef.current) return peerRef.current;
    const peer = createLanPeer();
    peer.ontrack = (event) => {
      const [stream] = event.streams;
      if (!stream) return;
      if (preview.current) preview.current.srcObject = stream;
      if (viewer.current) viewer.current.srcObject = stream;
      setState('live');
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed') setState('failed');
    };
    peerRef.current = peer;
    return peer;
  }, []);

  useRtcSignals('screen', (signal: RtcSignal) => {
    void (async () => {
      const peer = ensurePeer();
      try {
        await applyRemoteSignal(peer, signal);
        if (signal.kind === 'offer') {
          await shareLocalDescription(peer, 'screen', device);
          setState('connecting');
        }
      } catch (failure) {
        setError((failure as Error).message);
        setState('failed');
      }
    })();
  });

  const loadSources = useCallback(async () => {
    if (android) return;
    const list = await connectService.desktopSources();
    setSources(list);
    if (!sourceId && list.length > 0) setSourceId(list[0].id);
  }, [android, sourceId]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const start = async () => {
    if (android) {
      setError(t.screenMirror.desktopOnlySender);
      return;
    }
    setError('');
    setState('connecting');
    try {
      if (sourceId) await connectService.selectCaptureSource(sourceId);
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: {ideal: resolution === '1080p' ? 1920 : 1280},
          height: {ideal: resolution === '1080p' ? 1080 : 720},
          frameRate: {ideal: fps},
        },
        audio: false,
      });
      streamRef.current = stream;
      if (preview.current) preview.current.srcObject = stream;
      const peer = ensurePeer();
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));
      stream.getVideoTracks()[0]?.addEventListener('ended', () => stop());
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await shareLocalDescription(peer, 'screen', device);
      setActive(true);
    } catch (failure) {
      setError((failure as Error).message || t.screenMirror.captureFailed);
      setState('failed');
      setActive(false);
    }
  };

  const stop = () => {
    stopStream(streamRef.current);
    streamRef.current = null;
    peerRef.current?.close();
    peerRef.current = null;
    if (preview.current) preview.current.srcObject = null;
    if (viewer.current) viewer.current.srcObject = null;
    setActive(false);
    setState('idle');
  };

  useEffect(() => () => stop(), []);

  const tap = async (event: React.MouseEvent<HTMLVideoElement>) => {
    if (!pointerEnabled || !device) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    await connectService.moduleAction(device, 'pointer:click', {x, y, kind: 'click'});
  };

  const goFullscreen = async () => {
    const node = container.current;
    if (!node) return;
    try {
      await node.requestFullscreen();
      await (
        screen.orientation as ScreenOrientation & {lock?: (mode: string) => Promise<void>}
      ).lock?.('landscape');
    } catch {
      /* navegador sem lock de orientação */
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
            <MonitorPlay className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
              {t.screenMirror.title}
            </h3>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              {isConnected && deviceName
                ? t.screenMirror.subtitle.replace('{{name}}', deviceName)
                : t.screenMirror.disconnected}
            </p>
          </div>
        </div>
        <span
          className="text-[10px] px-2 py-0.5 rounded-full"
          style={{
            backgroundColor:
              state === 'live' ? 'rgba(74, 222, 128, 0.15)' : 'rgba(var(--accent-rgb), 0.15)',
            color: state === 'live' ? '#4ADE80' : 'var(--accent-color)',
          }}
        >
          {state === 'live'
            ? t.screenMirror.live
            : state === 'connecting'
              ? t.screenMirror.connecting
              : t.screenMirror.idle}
        </span>
      </header>

      <div ref={container} className="relative rounded-xl bg-black overflow-hidden">
        <video
          ref={android ? viewer : preview}
          autoPlay
          playsInline
          muted
          onClick={(event) => void tap(event)}
          className={`w-full aspect-video object-contain ${pointerEnabled ? 'cursor-crosshair' : ''}`}
        />
        {state !== 'live' && (
          <div className="absolute inset-0 flex items-center justify-center">
            {android ? (
              <Smartphone className="w-8 h-8 text-[#3F3F46]" />
            ) : (
              <Monitor className="w-8 h-8 text-[#3F3F46]" />
            )}
          </div>
        )}
      </div>

      {!android && (
        <div className="grid gap-2">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {sources.map((source) => (
              <button
                key={source.id}
                type="button"
                onClick={() => setSourceId(source.id)}
                className="shrink-0 rounded-lg overflow-hidden"
                style={{
                  border:
                    sourceId === source.id
                      ? '1px solid rgba(var(--accent-rgb), 0.7)'
                      : '1px solid #27272A',
                  opacity: sourceId === source.id ? 1 : 0.6,
                }}
                title={source.name}
              >
                {source.thumbnail ? (
                  <img src={source.thumbnail} alt={source.name} className="w-24 h-14 object-cover" />
                ) : (
                  <span className="block w-24 h-14 bg-[#18181B]" />
                )}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={resolution}
              onChange={(event) => setResolution(event.target.value as '720p' | '1080p')}
              className="rounded-lg bg-[#18181B] border border-[#27272A] px-2 py-1.5 text-[11px] text-[#FAFAFA]"
            >
              <option value="720p">720p</option>
              <option value="1080p">1080p</option>
            </select>
            <select
              value={fps}
              onChange={(event) => setFps(Number(event.target.value) === 30 ? 30 : 60)}
              className="rounded-lg bg-[#18181B] border border-[#27272A] px-2 py-1.5 text-[11px] text-[#FAFAFA]"
            >
              <option value={30}>30 FPS</option>
              <option value={60}>60 FPS</option>
            </select>
            <button
              type="button"
              disabled={!isConnected}
              onClick={() => void (active ? stop() : start())}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold disabled:opacity-40"
              style={{
                backgroundColor: active ? 'rgba(239, 68, 68, 0.16)' : 'rgba(var(--accent-rgb), 0.18)',
                color: active ? '#FCA5A5' : 'var(--accent-color)',
                border: '1px solid rgba(var(--accent-rgb), 0.35)',
              }}
            >
              {active ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {active ? t.screenMirror.stop : t.screenMirror.start}
            </button>
            <button
              type="button"
              onClick={() => void goFullscreen()}
              className="px-2.5 py-1.5 rounded-lg text-[10px] text-[#A1A1AA]"
              style={{backgroundColor: '#18181B', border: '1px solid #27272A'}}
            >
              {t.screenMirror.fullscreen}
            </button>
          </div>
        </div>
      )}

      {android && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPointerEnabled((current) => !current)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px]"
            style={{
              backgroundColor: pointerEnabled ? 'rgba(var(--accent-rgb), 0.18)' : '#18181B',
              color: pointerEnabled ? 'var(--accent-color)' : '#A1A1AA',
              border: '1px solid #27272A',
            }}
          >
            <MousePointerClick className="w-3.5 h-3.5" /> {t.screenMirror.pointer}
          </button>
          <button
            type="button"
            onClick={() => void goFullscreen()}
            className="px-2.5 py-1.5 rounded-lg text-[10px] text-[#A1A1AA]"
            style={{backgroundColor: '#18181B', border: '1px solid #27272A'}}
          >
            {t.screenMirror.landscape}
          </button>
        </div>
      )}

      {error && <p className="text-[11px] text-[#F87171]">{error}</p>}
    </section>
  );
}
