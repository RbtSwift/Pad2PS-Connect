import {Camera, CameraOff, Mic, RefreshCw, SwitchCamera, VideoOff, Webcam} from 'lucide-react';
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

interface RemoteCameraMicModuleProps {
  deviceName: string | null;
  isConnected: boolean;
  device: Device | null;
}

type Facing = 'user' | 'environment';

function isAndroid(): boolean {
  return Boolean(
    (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
  );
}

export function RemoteCameraMicModule({
  deviceName,
  isConnected,
  device,
}: RemoteCameraMicModuleProps) {
  const {t} = useI18n();
  const android = isAndroid();
  const [facing, setFacing] = useState<Facing>('environment');
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [withAudio, setWithAudio] = useState(true);
  const [active, setActive] = useState(false);
  const [state, setState] = useState<'idle' | 'connecting' | 'live' | 'failed'>('idle');
  const [error, setError] = useState('');
  const [virtualSource, setVirtualSource] = useState('');
  const [v4l2Hint, setV4l2Hint] = useState('');
  const localVideo = useRef<HTMLVideoElement | null>(null);
  const remoteVideo = useRef<HTMLVideoElement | null>(null);
  const remoteAudio = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);

  const ensurePeer = useCallback(() => {
    if (peerRef.current) return peerRef.current;
    const peer = createLanPeer();
    peer.ontrack = (event) => {
      const [stream] = event.streams;
      if (!stream) return;
      if (remoteVideo.current && event.track.kind === 'video') remoteVideo.current.srcObject = stream;
      if (remoteAudio.current && event.track.kind === 'audio') {
        remoteAudio.current.srcObject = stream;
        void remoteAudio.current.play().catch(() => undefined);
      }
      setState('live');
    };
    peer.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) {
        setState(peer.connectionState === 'closed' ? 'idle' : 'failed');
      }
    };
    peerRef.current = peer;
    return peer;
  }, []);

  useRtcSignals('camera', (signal: RtcSignal) => {
    void (async () => {
      const peer = ensurePeer();
      try {
        await applyRemoteSignal(peer, signal);
        if (signal.kind === 'offer') {
          await shareLocalDescription(peer, 'camera', device);
          setState('connecting');
        }
      } catch (failure) {
        setError((failure as Error).message);
        setState('failed');
      }
    })();
  });

  const start = async () => {
    if (!android) {
      setError(t.remoteCameraMic.desktopReceiver);
      return;
    }
    setError('');
    setState('connecting');
    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: facing,
          width: {ideal: resolution === '1080p' ? 1920 : 1280},
          height: {ideal: resolution === '1080p' ? 1080 : 720},
          frameRate: {ideal: 30},
        },
        audio: withAudio,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (localVideo.current) localVideo.current.srcObject = stream;
      const peer = ensurePeer();
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await shareLocalDescription(peer, 'camera', device);
      setActive(true);
    } catch (failure) {
      setError((failure as Error).message || t.remoteCameraMic.permissionDenied);
      setState('failed');
      setActive(false);
    }
  };

  const stop = () => {
    stopStream(streamRef.current);
    streamRef.current = null;
    peerRef.current?.close();
    peerRef.current = null;
    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    setActive(false);
    setState('idle');
  };

  const switchCamera = async () => {
    if (!active) return;
    stop();
    setFacing((current) => (current === 'user' ? 'environment' : 'user'));
    await start();
  };

  useEffect(() => () => stop(), []);

  const createVirtualMic = async () => {
    const result = await connectService.streamControl('virtual-mic');
    if (result.ok) setVirtualSource(String(result.source || ''));
    else setError(String(result.hint || result.error || t.remoteCameraMic.virtualMicFailed));
  };

  const checkV4l2 = async () => {
    const result = await connectService.streamControl('v4l2-status');
    setV4l2Hint(String(result.hint || ''));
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
            <Webcam className="w-4 h-4" style={{color: 'var(--accent-color)'}} />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[#FAFAFA] truncate">
              {t.remoteCameraMic.title}
            </h3>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              {isConnected && deviceName
                ? t.remoteCameraMic.subtitle.replace('{{name}}', deviceName)
                : t.remoteCameraMic.disconnected}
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
            ? t.remoteCameraMic.live
            : state === 'connecting'
              ? t.remoteCameraMic.connecting
              : t.remoteCameraMic.idle}
        </span>
      </header>

      <div className="grid gap-2">
        <video
          ref={android ? localVideo : remoteVideo}
          autoPlay
          playsInline
          muted={android}
          className="w-full aspect-video rounded-xl bg-black object-cover"
        />
        <audio ref={remoteAudio} autoPlay />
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
        <button
          type="button"
          onClick={() => setWithAudio((current) => !current)}
          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] ${
            withAudio ? 'text-[#FAFAFA]' : 'text-[#71717A]'
          }`}
          style={{backgroundColor: '#18181B', border: '1px solid #27272A'}}
        >
          <Mic className="w-3.5 h-3.5" /> {t.remoteCameraMic.microphone}
        </button>
        {android && (
          <button
            type="button"
            onClick={() => void switchCamera()}
            className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-[#A1A1AA]"
            style={{backgroundColor: '#18181B', border: '1px solid #27272A'}}
          >
            <SwitchCamera className="w-3.5 h-3.5" /> {t.remoteCameraMic.swap}
          </button>
        )}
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
          {active ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
          {active ? t.remoteCameraMic.stop : t.remoteCameraMic.start}
        </button>
      </div>

      {!android && (
        <div className="rounded-xl p-3 space-y-2" style={{backgroundColor: '#18181B'}}>
          <p className="text-[11px] text-[#A1A1AA]">{t.remoteCameraMic.virtualMicDesc}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void createVirtualMic()}
              className="px-2.5 py-1.5 rounded-lg text-[10px] font-semibold"
              style={{
                backgroundColor: 'rgba(var(--accent-rgb), 0.18)',
                color: 'var(--accent-color)',
                border: '1px solid rgba(var(--accent-rgb), 0.4)',
              }}
            >
              {t.remoteCameraMic.createVirtualMic}
            </button>
            <button
              type="button"
              onClick={() => void checkV4l2()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] text-[#A1A1AA]"
              style={{backgroundColor: '#09090B', border: '1px solid #27272A'}}
            >
              <RefreshCw className="w-3 h-3" /> {t.remoteCameraMic.checkV4l2}
            </button>
          </div>
          {virtualSource && (
            <p className="text-[10px] text-[#4ADE80]">
              {t.remoteCameraMic.virtualMicReady.replace('{{source}}', virtualSource)}
            </p>
          )}
          {v4l2Hint && <p className="text-[10px] text-[#FBBF24]">{v4l2Hint}</p>}
        </div>
      )}

      {android && (
        <p className="text-[10px] text-[#52525B] flex items-center gap-1.5">
          <VideoOff className="w-3 h-3" /> {t.remoteCameraMic.androidSender}
        </p>
      )}
      {error && <p className="text-[11px] text-[#F87171]">{error}</p>}
    </section>
  );
}
