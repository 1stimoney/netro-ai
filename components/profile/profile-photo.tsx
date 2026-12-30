'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';

import Link from 'next/link';
import Image from 'next/image';

import { useAction, useMutation, useQuery } from 'convex/react';

import {
  ArrowLeft,
  Camera,
  ImagePlus,
  Upload,
  Trash2,
  X,
  ShieldCheck,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import type { Id } from '@/convex/_generated/dataModel';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

import { useConfirm } from '@/components/liquid/liquid-confirm';

import ProfileAvatar from './profile-avatar';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface SelectedPhoto {
  file: File;
  preview: string;
  expectedVersion: Id<'_storage'> | null;
}

const uploadErrors = {
  invalid_image:
    'Choose a valid, non-animated JPEG, PNG or WebP image within the supported dimensions.',

  file_too_large: 'Your photograph must be smaller than or equal to 5 MiB.',

  photo_changed:
    'Your photo changed in another session. Choose the image again.',

  rate_limited: 'Please allow 15 seconds between upload attempts.',
};

/* ========================================
   PROFILE PHOTO WORKSPACE
======================================== */

export default function ProfilePhoto() {
  const { notify } = useLiquid();
  const { confirm } = useConfirm();

  const investor = useQuery(api.auth.identity.current, {});

  const photo = useQuery(api.profile.photos.current, {});

  const upload = useAction(api.profile['photo_actions'].upload);

  const remove = useMutation(api.profile.photos.remove);

  const fileInput = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);

  const [selected, setSelected] = useState<SelectedPhoto | null>(null);

  const [pending, setPending] = useState<'upload' | 'remove' | null>(null);

  const [error, setError] = useState('');

  const preview = selected?.preview;

  /* RELEASE TEMPORARY BROWSER IMAGE URL */

  useEffect(() => {
    return () => {
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [preview]);

  /* ======================================
     SELECT AND PREVIEW IMAGE
  ====================================== */

  function handleSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    // Allow the same file to be selected again.
    event.target.value = '';

    if (!file || inFlight.current || !photo) {
      return;
    }

    setError('');

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Choose a JPEG, PNG or WebP image.');
      return;
    }

    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      setError('Choose an image up to 5 MiB.');
      return;
    }

    setSelected({
      file,
      preview: URL.createObjectURL(file),
      expectedVersion: photo.version,
    });
  }

  /* ======================================
     SAVE PROFILE PHOTO
  ====================================== */

  async function handleUpload() {
    if (inFlight.current || !selected || !photo) {
      return;
    }

    if (selected.expectedVersion !== photo.version) {
      setError(uploadErrors.photo_changed);
      return;
    }

    inFlight.current = true;
    setPending('upload');
    setError('');

    try {
      const result = await upload({
        bytes: await selected.file.arrayBuffer(),

        expectedVersion: selected.expectedVersion,
      });

      if (!result.ok) {
        setError(uploadErrors[result.reason]);
        return;
      }

      setSelected(null);

      notify({
        type: 'success',
        title: 'Profile photo updated',
        message: 'Your new photograph has been saved.',
      });
    } catch {
      setError(
        'The upload could not be confirmed. Check your saved photo before retrying.',
      );

      notify({
        type: 'error',
        title: 'Unable to upload photograph',
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  /* ======================================
     CONFIRMED PHOTO REMOVAL
  ====================================== */

  async function handleRemove() {
    if (inFlight.current || !photo?.version) {
      return;
    }

    const expectedVersion = photo.version;

    inFlight.current = true;
    setPending('remove');
    setError('');

    try {
      const approved = await confirm({
        title: 'Remove your profile photo?',

        description:
          'Your photograph will be removed and your avatar will return to your initials.',

        variant: 'danger',
        confirmLabel: 'Remove photo',
        cancelLabel: 'Keep photo',
      });

      if (!approved) return;

      const result = await remove({
        expectedVersion,
      });

      if (!result.ok) {
        setError(uploadErrors.photo_changed);
        return;
      }

      setSelected(null);

      notify({
        type: 'success',
        title: 'Profile photo removed',
      });
    } catch {
      setError('Your photograph could not be removed. Please try again.');
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  /* ======================================
     LOADING AND AUTHORIZATION
  ====================================== */

  if (investor === undefined || photo === undefined) {
    return (
      <div aria-busy='true' className='mx-auto max-w-[680px] space-y-5'>
        <LiquidSkeleton className='h-10 w-48' />

        <LiquidSkeleton className='h-[420px] rounded-[28px]' />
      </div>
    );
  }

  if (investor === null || photo === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Profile photo information is unavailable.
      </p>
    );
  }

  const busy = pending !== null;

  const staleSelection =
    selected !== null && selected.expectedVersion !== photo.version;

  return (
    <section
      aria-labelledby='photo-heading'
      className='
        netro-reveal mx-auto
        w-full min-w-0 max-w-[680px]
        space-y-6
      '>
      {/* BACK NAVIGATION */}

      <Link
        href='/profile'
        prefetch={false}
        className='
          inline-flex items-center gap-2
          text-xs font-medium text-muted
          hover:text-primary
        '>
        <ArrowLeft size={16} aria-hidden='true' />
        Back to profile
      </Link>

      {/* PAGE HEADER */}

      <div>
        <div
          className='
            flex size-14 items-center
            justify-center rounded-[20px]
            bg-primary-light text-primary
          '>
          <Camera size={27} strokeWidth={1.7} />
        </div>

        <h1
          id='photo-heading'
          className='
            mt-5 text-[34px] font-semibold
            tracking-[-0.055em]
            sm:text-[42px]
          '>
          Profile photo
        </h1>

        <p className='mt-2 text-sm text-muted'>
          Personalize your Netro AI account.
        </p>
      </div>

      {/* PROFILE PHOTO CARD */}

      <div
        aria-busy={busy}
        className='
          glass-card space-y-6
          rounded-[30px] border
          border-border bg-white/90
          p-5 sm:p-8
        '>
        {/* CURRENT PHOTO OR LOCAL PREVIEW */}

        <div className='flex flex-col items-center gap-4'>
          <div className='relative'>
            {selected ? (
              <Image
                src={selected.preview}
                alt='Selected profile photo preview'
                width={96}
                height={96}
                unoptimized
                onError={() => {
                  setSelected(null);
                  setError('This image could not be previewed.');
                }}
                className='
                  size-24 rounded-full
                  border border-indigo-100
                  object-cover
                '
              />
            ) : (
              <ProfileAvatar
                firstName={investor.firstName}
                lastName={investor.lastName}
                size='large'
              />
            )}

            <button
              type='button'
              disabled={busy}
              aria-label='Choose profile photo'
              onClick={() => fileInput.current?.click()}
              className='
                absolute bottom-0 right-0
                flex size-9 items-center
                justify-center rounded-full
                border-2 border-white
                bg-foreground text-white
                disabled:opacity-50
              '>
              <Camera size={17} aria-hidden='true' />
            </button>
          </div>

          <p className='text-sm font-semibold'>
            {selected ? 'New photo preview' : 'Current profile photo'}
          </p>

          {selected && <p className='text-xs text-muted'>Not saved yet</p>}
        </div>

        {/* NATIVE FILE INPUT */}

        <input
          ref={fileInput}
          type='file'
          accept='image/jpeg,image/png,image/webp'
          onChange={handleSelection}
          disabled={busy}
          className='hidden'
        />

        {/* IMAGE SELECTION CONTROL */}

        <button
          type='button'
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          className='
            flex w-full flex-col
            items-center justify-center
            gap-3 rounded-[22px]
            border border-dashed
            border-indigo-200
            bg-primary-light/40
            px-4 py-8 text-center
            transition-colors
            hover:bg-primary-light
            disabled:opacity-50
            focus-visible:ring-2
            focus-visible:ring-primary
          '>
          <ImagePlus
            size={30}
            strokeWidth={1.5}
            className='text-primary'
            aria-hidden='true'
          />

          <span className='text-sm font-semibold'>
            {selected ? 'Choose another photo' : 'Choose a profile photo'}
          </span>

          <span className='text-xs text-muted'>
            JPEG, PNG or WebP · Up to 5 MiB
          </span>
        </button>

        {/* SELECTED FILE DETAILS */}

        {selected && (
          <div
            className='
              flex items-center justify-between
              gap-3 rounded-2xl border
              border-border p-3
            '>
            <div className='min-w-0'>
              <p className='truncate text-xs font-medium'>
                {selected.file.name}
              </p>

              <p className='mt-1 text-[11px] text-muted'>
                {(selected.file.size / 1024).toFixed(0)} KB
              </p>
            </div>

            <button
              type='button'
              aria-label='Discard selected photo'
              disabled={busy}
              onClick={() => {
                setSelected(null);
                setError('');
              }}
              className='
                flex size-9 shrink-0
                items-center justify-center
                rounded-full bg-gray-100
                text-muted
                hover:bg-gray-200
              '>
              <X size={17} aria-hidden='true' />
            </button>
          </div>
        )}

        {/* ERRORS */}

        {(error || staleSelection) && (
          <p
            role='alert'
            className='
              rounded-2xl border border-red-100
              bg-red-50 p-4 text-xs
              leading-relaxed text-red-700
            '>
            {error || uploadErrors.photo_changed}
          </p>
        )}

        {/* SAVE AND REMOVE CONTROLS */}

        <LiquidButton
          loading={pending === 'upload'}
          loadingLabel='Processing photo...'
          disabled={busy || !selected || staleSelection}
          onClick={handleUpload}
          className='w-full'>
          <Upload size={17} aria-hidden='true' />
          Save profile photo
        </LiquidButton>

        {photo.version && (
          <LiquidButton
            variant='secondary'
            loading={pending === 'remove'}
            loadingLabel='Removing photo...'
            disabled={busy}
            onClick={handleRemove}
            className='w-full text-red-600'>
            <Trash2 size={17} aria-hidden='true' />
            Remove profile photo
          </LiquidButton>
        )}
      </div>

      {/* PRIVACY AND KYC NOTICE */}

      <div
        className='
          flex items-start gap-3
          rounded-[22px] border
          border-indigo-100
          bg-primary-light/60 p-5
        '>
        <ShieldCheck
          size={22}
          className='shrink-0 text-primary'
          aria-hidden='true'
        />

        <div>
          <h2 className='text-sm font-semibold'>
            Profile photo and identity verification
          </h2>

          <p className='mt-2 text-xs leading-relaxed text-muted'>
            Your profile photograph is used for account personalization. It is
            not a KYC verification selfie and does not establish your identity.
          </p>

          <p className='mt-2 text-xs text-muted'>
            Use a non-sensitive test image during development.
          </p>
        </div>
      </div>
    </section>
  );
}
