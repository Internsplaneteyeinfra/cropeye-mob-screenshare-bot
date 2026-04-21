import { useState, useCallback, useRef } from 'react';

export function useScreenCapture() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const startCapture = useCallback(async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" } as any,
        audio: false,
      });
      setStream(mediaStream);

      // Create a hidden video element to process frames
      const video = document.createElement('video');
      video.srcObject = mediaStream;
      video.play();
      videoRef.current = video;

      // Clean up when stream ends
      mediaStream.getVideoTracks()[0].onended = () => {
        stopCapture();
      };

      return mediaStream;
    } catch (err) {
      console.error("Error sharing screen:", err);
      return null;
    }
  }, []);

  const stopCapture = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
  }, [stream]);

  const captureFrame = useCallback((): string | null => {
    if (!videoRef.current || !stream) return null;

    if (!canvasRef.current) {
      canvasRef.current = document.createElement('canvas');
    }

    const canvas = canvasRef.current;
    const video = videoRef.current;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      // Return base64 string without the prefix
      return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
    }
    
    return null;
  }, [stream]);

  return { stream, startCapture, stopCapture, captureFrame };
}
