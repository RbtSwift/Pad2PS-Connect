import {useEffect, useRef} from 'react';
import {connectService} from './connectService';
import type {Device} from '../types/connect';
import type {RtcSignal} from './lanProtocol';

export type RtcModule = 'screen' | 'camera' | 'audio';

/**
 * WebRTC ponto a ponto na rede local (sem STUN/TURN, sem nuvem).
 *
 * O handshake (offer/answer/candidate) viaja na sessão TCP cifrada da porta 1716;
 * a mídia em si vai direto entre os dois aparelhos pelo canal P2P do WebRTC.
 */
export function createLanPeer(): RTCPeerConnection {
  return new RTCPeerConnection({
    iceServers: [],
    iceCandidatePoolSize: 0,
    bundlePolicy: 'max-bundle',
  });
}

/** Encaminha a descrição local e os candidatos ICE para o par. */
export async function shareLocalDescription(
  peer: RTCPeerConnection,
  module: RtcModule,
  device: Device | null
): Promise<void> {
  peer.onicecandidate = (event) => {
    if (!event.candidate) return;
    void connectService.sendRtcSignal(device, module, {
      kind: 'candidate',
      candidate: event.candidate.toJSON(),
    });
  };
  const description = peer.localDescription;
  if (!description) return;
  await connectService.sendRtcSignal(device, module, {
    kind: description.type === 'offer' ? 'offer' : 'answer',
    sdp: description.sdp,
  });
}

/** Assina a sinalização recebida do par para o módulo atual. */
const MODULE_BY_PURPOSE: Record<RtcModule, string> = {
  screen: 'screenMirror',
  camera: 'remoteCameraMic',
  audio: 'wirelessAudioSink',
};

export function useRtcSignals(
  module: RtcModule,
  handler: (signal: RtcSignal) => void
): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(
    () =>
      connectService.subscribe((event) => {
        if (event.type === 'rtc:signal' && event.module === MODULE_BY_PURPOSE[module]) {
          ref.current(event.signal);
        }
      }),
    [module]
  );
}

/** Aplica um sinal remoto (offer/answer/candidate) no peer local. */
export async function applyRemoteSignal(
  peer: RTCPeerConnection,
  signal: RtcSignal
): Promise<void> {
  if (signal.kind === 'candidate' && signal.candidate) {
    try {
      await peer.addIceCandidate(signal.candidate as RTCIceCandidateInit);
    } catch {
      /* candidato atrasado: ignorado, o ICE renegocia sozinho */
    }
    return;
  }
  if (signal.kind === 'offer' && signal.sdp) {
    await peer.setRemoteDescription({type: 'offer', sdp: signal.sdp});
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    return;
  }
  if (signal.kind === 'answer' && signal.sdp) {
    await peer.setRemoteDescription({type: 'answer', sdp: signal.sdp});
  }
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}
