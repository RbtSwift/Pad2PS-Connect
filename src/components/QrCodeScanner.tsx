import jsQR from 'jsqr';
import {useEffect, useRef, useState} from 'react';

interface QrCodeScannerProps {
  active: boolean;
  onResult: (text: string) => void;
  onError?: (message: string) => void;
}

/**
 * Leitor de QR Code com a câmera do aparelho (getUserMedia + jsQR).
 * No Android o WebView recebe permissão de câmera via MainActivity.
 */
export function QrCodeScanner({active, onResult, onError}: QrCodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const resultRef = useRef(onResult);
  const errorRef = useRef(onError);
  const [error, setError] = useState<string | null>(null);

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

    void (async () => {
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
        setError(message);
        errorRef.current?.(message);
      }
    })();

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
        className="w-full h-full object-cover"
      />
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
