'use client';

import { useEffect, useRef, useState } from 'react';

import Image from 'next/image';

import { useAction, useMutation, useQuery } from 'convex/react';

import { ConvexError } from 'convex/values';
import type { FunctionReturnType } from 'convex/server';

import {
  ScanFace,
  Camera,
  ImagePlus,
  CheckCircle2,
  ShieldCheck,
  Upload,
  Trash2,
  RotateCcw,
  LockKeyhole,
  X,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

import SelfieCamera from './selfie_camera';

type SelfieState = NonNullable<
  FunctionReturnType<typeof api.kyc.selfie.current>
>;

type UploadTarget = {
  applicationId: SelfieState['applicationId'];
  expectedRevision: number;
  expectedProfileRevision: number;
};

type SelectedSelfie = {
  file: File;
  preview: string;
  target: UploadTarget;
};

const MAX_BYTES = 3 * 1024 * 1024;

const cardClassName =
  'glass-card rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

function getTarget(data: SelfieState): UploadTarget {
  return {
    applicationId: data.applicationId,
    expectedRevision: data.documentRevision,
    expectedProfileRevision: data.profileRevision,
  };
}

function targetMatches(target: UploadTarget, data: SelfieState) {
  return (
    target.applicationId === data.applicationId &&
    target.expectedRevision === data.documentRevision &&
    target.expectedProfileRevision === data.profileRevision
  );
}

function errorMessage(error: unknown) {
  if (error instanceof ConvexError && typeof error.data === 'string') {
    return error.data;
  }

  return 'The operation could not be confirmed. Check your current verification status before retrying.';
}

export default function SelfieSubmission() {
  const { notify } = useLiquid();
  const confirm = useConfirm();

  const data = useQuery(api.kyc.selfie.current, {});

  const upload = useAction(api.kyc.selfie_actions.upload);

  const remove = useMutation(api.kyc.selfie.remove);

  const fileInput = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);

  const [cameraTarget, setCameraTarget] = useState<UploadTarget | null>(null);

  const [selected, setSelected] = useState<SelectedSelfie | null>(null);

  const [acknowledged, setAcknowledged] = useState(false);

  const [pending, setPending] = useState<'upload' | 'remove' | null>(null);

  const [error, setError] = useState('');

  const preview = selected?.preview;

  // Release local preview URLs after replacement
  // or component unmount.

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function discardSelection() {
    setSelected(null);
    setAcknowledged(false);
  }

  function selectImage(file: File, target: UploadTarget) {
    if (!data?.canUpload || inFlight.current) return;

    setError('');
    discardSelection();

    if (!targetMatches(target, data)) {
      setError('Your application changed. Capture or select the image again.');

      return;
    }

    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size === 0 ||
      file.size > MAX_BYTES
    ) {
      setError('Choose a JPEG, PNG or WebP image up to 3 MiB.');

      return;
    }

    setSelected({
      file,
      preview: URL.createObjectURL(file),
      target,
    });
  }

  function openCamera() {
    if (!data?.canUpload || inFlight.current) return;

    discardSelection();
    setError('');
    setCameraTarget(getTarget(data));
  }

  async function run(
    operation: 'upload' | 'remove',
    task: () => Promise<void>,
  ) {
    if (inFlight.current) return;

    inFlight.current = true;

    setPending(operation);
    setError('');

    try {
      await task();
    } catch (error) {
      const message = errorMessage(error);

      setError(message);

      notify({
        type: 'error',
        title: 'Selfie operation unsuccessful',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  async function handleUpload() {
    if (
      !data?.canUpload ||
      !selected ||
      !acknowledged ||
      !targetMatches(selected.target, data)
    ) {
      return;
    }

    const image = selected;

    await run('upload', async () => {
      const result = await upload({
        ...image.target,
        bytes: await image.file.arrayBuffer(),
        syntheticAcknowledged: true,
      });

      if (!result.ok) {
        throw new Error('Unable to save selfie.');
      }

      discardSelection();

      notify({
        type: 'success',
        title: 'Verification selfie saved',
        message:
          'Your selfie evidence has been attached to your verification draft.',
      });
    });
  }

  async function handleRemove() {
    if (!data?.canRemove || !data.selfie || selected || cameraTarget) {
      return;
    }

    const target = getTarget(data);

    await run('remove', async () => {
      const approved = await confirm({
        title: 'Remove verification selfie?',

        description:
          'Your saved selfie evidence will be removed from this verification draft.',

        variant: 'danger',

        confirmLabel: 'Remove selfie',
        cancelLabel: 'Keep selfie',
      });

      if (!approved) return;

      await remove(target);

      notify({
        type: 'success',
        title: 'Verification selfie removed',
      });
    });
  }

  if (data === undefined) {
    return <LiquidSkeleton className='h-64 rounded-[26px]' />;
  }

  if (data === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Selfie information is unavailable.
      </p>
    );
  }

  const busy = pending !== null;

  const staleSelection =
    selected !== null && !targetMatches(selected.target, data);

  const cameraAvailable =
    cameraTarget !== null &&
    data.canUpload &&
    targetMatches(cameraTarget, data);

  const blockedReason = !data.snapshotCurrent
    ? 'Your identity information has changed. Remove old evidence before refreshing your verification draft.'
    : !data.documentsComplete
      ? 'Complete the required identity documents and proof of address first.'
      : !data.enabled
        ? 'Verification selfie uploads are currently disabled.'
        : 'This application is not currently eligible for selfie uploads.';

  return (
    <section
      id='verification-selfie'
      aria-labelledby='selfie-heading'
      aria-busy={busy}
      className={`${cardClassName} scroll-mt-28 space-y-6`}>
      {/* Section introduction */}

      <div className='flex items-start gap-3'>
        <div className='flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-light text-primary'>
          <ScanFace size={26} strokeWidth={1.7} aria-hidden='true' />
        </div>

        <div className='min-w-0 flex-1'>
          <h2 id='selfie-heading' className='text-lg font-semibold'>
            Verification selfie
          </h2>

          <p className='mt-1 text-xs leading-relaxed text-muted'>
            Provide separate facial image evidence for future identity review.
          </p>
        </div>

        {data.selfie && (
          <CheckCircle2
            size={21}
            className='shrink-0 text-emerald-600'
            aria-label='Selfie saved'
          />
        )}
      </div>

      {/* Saved selfie information */}

      {data.selfie && (
        <div className='rounded-[20px] border border-emerald-100 bg-emerald-50/60 p-4'>
          <div className='flex items-center gap-3'>
            <div className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600'>
              <CheckCircle2 size={21} aria-hidden='true' />
            </div>

            <div className='min-w-0'>
              <p className='text-sm font-semibold text-emerald-800'>
                Selfie evidence saved
              </p>

              <p className='mt-1 text-[11px] text-emerald-700'>
                {Math.ceil(data.selfie.sizeBytes / 1024)} KiB
                {' · '}
                {new Intl.DateTimeFormat('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'UTC',
                }).format(new Date(data.selfie.createdAt))}
              </p>

              <p className='mt-1 text-[11px] text-muted'>
                Awaiting future identity review
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Eligibility gate */}

      {!data.canUpload && (
        <div className='flex items-start gap-3 rounded-[20px] border border-amber-100 bg-amber-50 p-4'>
          <LockKeyhole
            size={19}
            className='mt-0.5 shrink-0 text-amber-700'
            aria-hidden='true'
          />

          <p role='status' className='text-xs leading-relaxed text-amber-800'>
            {blockedReason}
          </p>
        </div>
      )}

      {/* Development privacy notice */}

      <div className='flex items-start gap-3 rounded-[20px] border border-indigo-100 bg-primary-light/50 p-4'>
        <ShieldCheck
          size={20}
          className='shrink-0 text-primary'
          aria-hidden='true'
        />

        <div>
          <h3 className='text-xs font-semibold'>
            Synthetic test evidence only
          </h3>

          <p className='mt-2 text-xs leading-relaxed text-muted'>
            Do not capture or upload a real person's face. Use an artificial
            test portrait to validate the camera and storage workflow.
          </p>
        </div>
      </div>

      {/* Camera capture */}

      {cameraTarget &&
        (cameraAvailable ? (
          <SelfieCamera
            onClose={() => setCameraTarget(null)}
            onCapture={(file) => {
              const target = cameraTarget;

              setCameraTarget(null);
              selectImage(file, target);
            }}
          />
        ) : (
          <div className='rounded-2xl bg-surface p-4'>
            <p className='text-xs text-muted'>
              Your application changed while the camera was open. Camera capture
              has stopped.
            </p>

            <LiquidButton
              variant='secondary'
              onClick={() => setCameraTarget(null)}
              className='mt-3 w-full'>
              Close camera
            </LiquidButton>
          </div>
        ))}

      {/* Capture or choose an image */}

      {!cameraTarget && !selected && data.canUpload && (
        <div className='space-y-3'>
          <div className='grid gap-3 sm:grid-cols-2'>
            <button
              type='button'
              onClick={openCamera}
              disabled={busy}
              className='flex flex-col items-center justify-center gap-3 rounded-[22px] border border-indigo-200 bg-primary-light/60 p-6 text-center transition-colors hover:bg-primary-light disabled:opacity-50'>
              <div className='flex size-12 items-center justify-center rounded-2xl bg-white text-primary'>
                <Camera size={25} aria-hidden='true' />
              </div>

              <span className='text-sm font-semibold'>Open camera</span>

              <span className='text-[11px] text-muted'>
                Capture a test image
              </span>
            </button>

            <button
              type='button'
              onClick={() => fileInput.current?.click()}
              disabled={busy}
              className='flex flex-col items-center justify-center gap-3 rounded-[22px] border border-dashed border-indigo-200 bg-surface p-6 text-center hover:bg-primary-light/40 disabled:opacity-50'>
              <div className='flex size-12 items-center justify-center rounded-2xl bg-primary-light text-primary'>
                <ImagePlus size={25} aria-hidden='true' />
              </div>

              <span className='text-sm font-semibold'>Choose test image</span>

              <span className='text-[11px] text-muted'>JPEG, PNG or WebP</span>
            </button>
          </div>

          <input
            ref={fileInput}
            type='file'
            accept='image/jpeg,image/png,image/webp'
            disabled={busy}
            className='hidden'
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];

              event.currentTarget.value = '';

              if (file) {
                selectImage(file, getTarget(data));
              }
            }}
          />

          <p className='text-center text-[11px] text-muted'>
            Up to 3 MiB. Both image dimensions must be at least 480 pixels.
          </p>
        </div>
      )}

      {/* Local image preview */}

      {selected && (
        <div className='space-y-4'>
          <div className='flex items-center justify-between gap-3'>
            <div>
              <h3 className='text-sm font-semibold'>Selfie preview</h3>

              <p className='mt-1 text-[11px] text-muted'>Not saved yet</p>
            </div>

            <button
              type='button'
              aria-label='Discard selfie preview'
              disabled={busy}
              onClick={discardSelection}
              className='flex size-10 items-center justify-center rounded-full bg-gray-100 text-muted hover:bg-gray-200'>
              <X size={19} aria-hidden='true' />
            </button>
          </div>

          <div className='overflow-hidden rounded-[22px] bg-[#111827] p-3'>
            <Image
              src={selected.preview}
              alt='Selected synthetic selfie preview'
              width={640}
              height={480}
              unoptimized
              className='max-h-[420px] w-full object-contain'
              onError={() => {
                discardSelection();
                setError('The selected image could not be previewed.');
              }}
            />
          </div>

          <label className='flex items-start gap-3 rounded-2xl border border-border p-4'>
            <input
              type='checkbox'
              checked={acknowledged}
              disabled={busy}
              onChange={(event) => setAcknowledged(event.target.checked)}
              className='mt-0.5 size-4 shrink-0 accent-indigo-500'
            />

            <span className='text-xs leading-relaxed'>
              I confirm this image is synthetic test evidence and does not
              contain a real person's face.
            </span>
          </label>

          {staleSelection && (
            <p role='status' className='text-xs text-amber-700'>
              Your application changed. Discard this image and capture or select
              it again.
            </p>
          )}

          <LiquidButton
            loading={pending === 'upload'}
            loadingLabel='Processing selfie...'
            disabled={
              busy || !acknowledged || staleSelection || !data.canUpload
            }
            onClick={handleUpload}
            className='w-full'>
            <Upload size={17} aria-hidden='true' />

            {data.selfie
              ? 'Replace verification selfie'
              : 'Save verification selfie'}
          </LiquidButton>

          <LiquidButton
            variant='secondary'
            disabled={busy || !data.canUpload}
            onClick={openCamera}
            className='w-full'>
            <RotateCcw size={16} aria-hidden='true' />
            Retake using camera
          </LiquidButton>

          <button
            type='button'
            disabled={busy}
            onClick={discardSelection}
            className='mx-auto block text-xs font-medium text-muted hover:text-primary'>
            Discard selected image
          </button>
        </div>
      )}

      {/* Remove existing evidence */}

      {data.selfie && data.canRemove && !selected && !cameraTarget && (
        <LiquidButton
          variant='secondary'
          loading={pending === 'remove'}
          loadingLabel='Removing selfie...'
          disabled={busy}
          onClick={handleRemove}
          className='w-full text-red-600'>
          <Trash2 size={17} aria-hidden='true' />
          Remove verification selfie
        </LiquidButton>
      )}

      {error && (
        <p
          role='alert'
          className='rounded-2xl border border-red-100 bg-red-50 p-4 text-xs leading-relaxed text-red-700'>
          {error}
        </p>
      )}

      <p className='text-[11px] leading-relaxed text-muted'>
        Saving a selfie does not establish a verified identity, perform a
        liveness check or approve your KYC application.
      </p>
    </section>
  );
}
