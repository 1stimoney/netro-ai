'use client';

import { useEffect, useRef, useState } from 'react';

import { Camera, LoaderCircle, X, AlertCircle } from 'lucide-react';

interface SelfieCameraProps {
  onCapture: (file: File) => void;
  onClose: () => void;
}

function cameraErrorMessage(error: unknown) {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
        return 'Camera permission was denied. Check your browser permissions or select a test image instead.';

      case 'NotFoundError':
        return 'No available camera was detected. Select a test image instead.';

      case 'NotReadableError':
        return 'Your camera may be in use by another application. Close it and try again.';

      case 'OverconstrainedError':
        return 'Your camera does not support the requested configuration.';
    }
  }

  return 'Unable to start the camera. Check your browser and device settings.';
}

export default function SelfieCamera({
  onCapture,
  onClose,
}: SelfieCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  const activeRef = useRef(false);
  const capturingRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState('');

  // Start the camera only while this component is mounted.

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;

    activeRef.current = true;

    const video = videoRef.current;

    async function startCamera() {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera unavailable in this context.');
        }

        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,

          video: {
            facingMode: { ideal: 'user' },

            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
        });

        // Permission may resolve after the user
        // has already closed the camera.

        if (cancelled || !video) {
          stream.getTracks().forEach((track) => track.stop());

          return;
        }

        video.srcObject = stream;

        await video.play();
      } catch (error) {
        stream?.getTracks().forEach((track) => track.stop());

        if (!cancelled) {
          setError(
            !window.isSecureContext
              ? 'Camera access requires HTTPS or a trusted local development address.'
              : cameraErrorMessage(error),
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      activeRef.current = false;

      stream?.getTracks().forEach((track) => track.stop());

      if (video) {
        video.pause();
        video.srcObject = null;
      }
    };
  }, []);

  // Capture one frame into a local JPEG.

  async function captureFrame() {
    const video = videoRef.current;

    if (!video || !ready || capturingRef.current || video.readyState < 2) {
      return;
    }

    capturingRef.current = true;
    setCapturing(true);
    setError('');

    try {
      const width = video.videoWidth;
      const height = video.videoHeight;

      if (Math.min(width, height) < 480) {
        throw new Error(
          'Camera resolution is too low. Choose a higher-resolution test image.',
        );
      }

      const scale = Math.min(1, 1600 / Math.max(width, height));

      const canvas = document.createElement('canvas');

      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);

      const context = canvas.getContext('2d');

      if (!context) {
        throw new Error('Unable to capture an image.');
      }

      // Capture the full, unmirrored camera frame.

      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', 0.92);
      });

      if (!blob) {
        throw new Error('Unable to capture an image.');
      }

      if (!activeRef.current) return;

      const file = new File([blob], 'verification-selfie.jpg', {
        type: 'image/jpeg',
      });

      onCapture(file);
    } catch (error) {
      if (activeRef.current) {
        setError(
          error instanceof Error
            ? error.message
            : 'Unable to capture an image.',
        );
      }
    } finally {
      capturingRef.current = false;

      if (activeRef.current) {
        setCapturing(false);
      }
    }
  }

  return (
    <div className='overflow-hidden rounded-[26px] bg-[#111827] text-white'>
      <div className='flex items-center justify-between gap-3 px-4 py-4'>
        <div className='flex items-center gap-2 text-xs'>
          <span
            className={`size-2 rounded-full ${
              ready && !error ? 'bg-emerald-400' : 'bg-gray-400'
            }`}
          />

          {error
            ? 'Camera unavailable'
            : ready
              ? 'Camera active'
              : 'Starting camera...'}
        </div>

        <button
          type='button'
          onClick={onClose}
          aria-label='Close camera'
          className='flex size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20'>
          <X size={20} aria-hidden='true' />
        </button>
      </div>

      <div className='relative isolate mx-3 aspect-[4/3] overflow-hidden rounded-[20px] bg-black sm:mx-5'>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onCanPlay={() => setReady(true)}
          className='size-full -scale-x-100 object-contain'
          aria-label='Live camera preview'
        />

        {!ready && !error && (
          <div className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#111827]'>
            <LoaderCircle
              size={30}
              className='animate-spin text-indigo-300 motion-reduce:animate-none'
              aria-hidden='true'
            />

            <p className='px-4 text-center text-xs text-gray-300'>
              Waiting for camera permission...
            </p>
          </div>
        )}

        {ready && !error && (
          <div
            aria-hidden='true'
            className='pointer-events-none absolute inset-0 flex items-center justify-center'>
            <div className='h-[82%] w-[53%] max-w-[300px] rounded-[50%] border-2 border-dashed border-indigo-300 shadow-[0_0_0_999px_rgba(0,0,0,0.3)]' />

            <div className='absolute left-[20%] right-[20%] top-1/2 border-t border-dashed border-indigo-300/60' />
          </div>
        )}

        {error && (
          <div
            role='alert'
            className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#111827] p-5 text-center'>
            <AlertCircle
              size={30}
              className='text-indigo-300'
              aria-hidden='true'
            />

            <p className='max-w-sm text-xs leading-relaxed text-gray-300'>
              {error}
            </p>
          </div>
        )}
      </div>

      <div className='flex flex-col items-center gap-4 px-5 py-6'>
        <p className='text-center text-xs leading-relaxed text-indigo-200'>
          Position your synthetic test subject within the oval guide.
        </p>

        <button
          type='button'
          aria-label='Capture selfie'
          disabled={!ready || capturing || Boolean(error)}
          onClick={captureFrame}
          className='flex size-16 items-center justify-center rounded-full border-4 border-white bg-indigo-500 text-white transition-transform active:scale-95 disabled:opacity-40 motion-reduce:transition-none'>
          {capturing ? (
            <LoaderCircle
              size={25}
              className='animate-spin motion-reduce:animate-none'
              aria-hidden='true'
            />
          ) : (
            <Camera size={26} aria-hidden='true' />
          )}
        </button>

        <span className='text-[11px] text-gray-300'>
          {capturing ? 'Capturing...' : 'Capture image'}
        </span>
      </div>
    </div>
  );
}
