import jsQR from 'jsqr';
import {useEffect, useRef, useState} from 'react';
import {connectService} from '../services/connectService';

interface QrCodeScannerProps {
  active: boolean;
  onResult: (text: string) => void;
  onError?: (message: string) => void;
}

/**
 * Leitor de QR Code. No Android usa a Activity nativa (CameraX + ZXing) com
 * permissão de câmera em tempo de execução; no Desktop/web cai para
 * getUserMedia + jsQR dentro do WebView.
 */
export function QrCodeScanner({active, onResult, onError}: QrCodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const resultRef = useRef(onResult);
  const errorRef = useRef(onError);
  const [error, setError] = useState<string | null>(null);
  const [nativeMode, setNativeMode] = useState(false);

  resultRef.current = onResult;
  errorRef.current = onError;

  useEffect(() => {
    if (!active) return;

    let stream: MediaStream | null = null;
    let frame = 0;
    let cancelled = false;
    let handled = false;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', {willReadFrequently: true});

    const stop = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    const reportError = (message: string) => {
      setError(message);
      errorRef.current?.(message);
    };

    const tick = () => {
      if (cancelled || handled) return;
      const video = videoRef.current;
      if (video && context && video.readyState === video.HAVE_ENOUGH_DATA) {
        const width = video.videoWidth;
        const height = video.videoHeight;
        if (width > 0 && height > 0) {
          canvas.width = width;
          canvas.height = height;
          context.drawImage(video, 0, 0, width, height);
          const image = context.getImageData(0, 0, width, height);
          const found = jsQR(image.data, width, height, {inversionAttempts: 'attemptBoth'});
          if (found && found.data) {
            handled = true;
            resultRef.current(found.data);
            return;
          }
        }
      }
      frame = window.requestAnimationFrame(tick);
    };

    const startWebCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Câmera não disponível neste ambiente.');
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: {ideal: 'environment'}},
          audio: false,
        });
        if (cancelled) {
          stop();
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        setError(null);
        frame = window.requestAnimationFrame(tick);
      } catch (reason) {
        const message =
          reason instanceof Error && reason.message
            ? reason.message
            : 'Não foi possível acessar a câmera.';
        reportError(message);
      }
    };

    const start = async () => {
      if (!connectService.hasNativeQrScanner()) {
        await startWebCamera();
        return;
      }
      setNativeMode(true);
      try {
        const text = await connectService.scanNativeQr();
        if (cancelled) return;
        if (text) {
          handled = true;
          resultRef.current(text);
          return;
        }
        reportError('Nenhum QR Code reconhecido. Toque em escanear novamente.');
      } catch (reason) {
        if (cancelled) return;
        const message =
          reason instanceof Error && reason.message
            ? reason.message
            : 'Leitor de QR Code encerrado.';
        // Cancelar não é erro fatal: só informa na interface.
        if (!/cancel|fechad|encerrad/i.test(message)) reportError(message);
      } finally {
        setNativeMode(false);
      }
    };

    void start();

    return () => {
      cancelled = true;
      stop();
    };
  }, [active]);

  return (
    <div className="relative w-full aspect-square max-w-[240px] mx-auto rounded-2xl overflow-hidden bg-[#0B0B0F] border-2 border-zinc-800">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`w-full h-full object-cover ${nativeMode ? 'opacity-30' : ''}`}
      />
      {nativeMode && (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-[#D4D4D8] bg-black/60">
          Abrindo o leitor nativo da câmera…
        </p>
      )}
      <div
        className="pointer-events-none absolute inset-6 rounded-xl border-2"
        style={{borderColor: 'rgba(var(--accent-rgb), 0.75)'}}
      />
      {error && (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-red-300 bg-black/70">
          {error}
        </p>
      )}
    </div>
  );
}
