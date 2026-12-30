'use client';

import { useEffect, useRef, useState } from 'react';

import Image from 'next/image';

import { useAction, useMutation, useQuery } from 'convex/react';

import { ConvexError } from 'convex/values';
import type { FunctionReturnType } from 'convex/server';

import {
  IdCard,
  ImagePlus,
  FileCheck2,
  Upload,
  Trash2,
  X,
  ShieldCheck,
  CheckCircle2,
  Circle,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

type DocumentState = NonNullable<
  FunctionReturnType<typeof api.kyc.documents.current>
>;

type DocumentType = NonNullable<DocumentState['documentType']>;

type UploadKind = 'identity_front' | 'identity_back' | 'proof_of_address';

type UploadTarget = {
  applicationId: DocumentState['applicationId'];
  expectedRevision: number;
  expectedProfileRevision: number;
  kind: UploadKind;
};

type SelectedImage = {
  file: File;
  preview: string;
  target: UploadTarget;
};

const MAX_BYTES = 3 * 1024 * 1024;

const documentTypes = [
  { value: 'national_id', label: 'National ID' },
  { value: 'passport', label: 'International passport' },
  { value: 'drivers_license', label: "Driver's license" },
] as const;

const cardClassName =
  'glass-card rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

const inputClassName =
  'min-h-12 w-full rounded-2xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-primary focus:ring-2 focus:ring-indigo-100 disabled:opacity-60';

function getTarget(data: DocumentState) {
  return {
    applicationId: data.applicationId,
    expectedRevision: data.documentRevision,
    expectedProfileRevision: data.profileRevision,
  };
}

function getErrorMessage(error: unknown) {
  if (error instanceof ConvexError && typeof error.data === 'string') {
    return error.data;
  }

  return 'The operation could not be confirmed. Review your latest application before retrying.';
}

// Document type and issuing country configuration.

function DocumentConfiguration({
  data,
  disabled,
  onSave,
}: {
  data: DocumentState;
  disabled: boolean;
  onSave: (documentType: DocumentType, issuingCountry: string) => Promise<void>;
}) {
  const [type, setType] = useState<DocumentType | ''>(data.documentType ?? '');

  const [country, setCountry] = useState(data.issuingCountry);

  const locked = disabled || !data.canUpload || data.identityTypeLocked;

  const unchanged =
    type === data.documentType && country.trim() === data.issuingCountry;

  return (
    <form
      className='space-y-5'
      onSubmit={(event) => {
        event.preventDefault();

        if (!locked && !unchanged && type && country.trim()) {
          void onSave(type, country);
        }
      }}>
      <fieldset disabled={locked}>
        <legend className='text-sm font-semibold'>
          Identity document type
        </legend>

        <div className='mt-3 grid gap-2 sm:grid-cols-3'>
          {documentTypes.map((item) => (
            <label
              key={item.value}
              className={`flex cursor-pointer items-center gap-2 rounded-2xl border p-4 text-xs font-medium ${
                type === item.value
                  ? 'border-indigo-300 bg-primary-light text-primary'
                  : 'border-border bg-white'
              } ${locked ? 'cursor-not-allowed opacity-70' : ''}`}>
              <input
                type='radio'
                name='document-type'
                value={item.value}
                checked={type === item.value}
                onChange={() => setType(item.value)}
                className='accent-indigo-500'
                required
              />

              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className='space-y-2'>
        <label htmlFor='issuing-country' className='block text-sm font-medium'>
          Issuing country
        </label>

        <input
          id='issuing-country'
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          placeholder='Enter issuing country'
          maxLength={100}
          required
          disabled={locked}
          className={inputClassName}
        />

        <p className='text-xs text-muted'>
          Enter the country that issued your identity document, which may differ
          from your country of residence.
        </p>
      </div>

      {data.identityTypeLocked ? (
        <p className='rounded-2xl bg-surface p-3 text-xs leading-relaxed text-muted'>
          Remove the saved front and back identity images before changing the
          document type or issuing country.
        </p>
      ) : (
        <LiquidButton
          type='submit'
          variant='secondary'
          disabled={locked || unchanged || !type || !country.trim()}
          className='w-full'>
          Save document configuration
        </LiquidButton>
      )}
    </form>
  );
}

export default function DocumentSubmission() {
  const { notify } = useLiquid();
  const { confirm } = useConfirm();

  const data = useQuery(api.kyc.documents.current, {});

  const configure = useMutation(api.kyc.documents.configure);
  const upload = useAction(api.kyc.document_actions.upload);
  const remove = useMutation(api.kyc.documents.remove);

  const [selected, setSelected] = useState<SelectedImage | null>(null);

  const [acknowledged, setAcknowledged] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');

  const inFlight = useRef(false);

  const preview = selected?.preview;

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const busy = pending !== null;

  function discardSelection() {
    setSelected(null);
    setAcknowledged(false);
  }

  async function run(operation: string, task: () => Promise<void>) {
    if (inFlight.current) return;

    inFlight.current = true;
    setPending(operation);
    setError('');

    try {
      await task();
    } catch (error) {
      const message = getErrorMessage(error);

      setError(message);

      notify({
        type: 'error',
        title: 'Document operation unsuccessful',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  function chooseFile(kind: UploadKind, file?: File) {
    if (!file || inFlight.current || !data?.canUpload) return;

    discardSelection();
    setError('');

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
      target: {
        ...getTarget(data),
        kind,
      },
    });
  }

  async function saveConfiguration(
    documentType: DocumentType,
    issuingCountry: string,
  ) {
    if (!data?.canUpload || selected) return;

    await run('configuration', async () => {
      await configure({
        ...getTarget(data),
        documentType,
        issuingCountry,
      });

      notify({
        type: 'success',
        title: 'Document configuration saved',
      });
    });
  }

  async function handleUpload() {
    if (!data?.canUpload || !selected || !acknowledged) return;

    const image = selected;

    await run('upload', async () => {
      await upload({
        ...image.target,
        bytes: await image.file.arrayBuffer(),
        syntheticAcknowledged: true,
      });

      discardSelection();

      notify({
        type: 'success',
        title: 'Document image saved',
        message: 'Your evidence has been attached to your verification draft.',
      });
    });
  }

  async function handleRemove(kind: UploadKind) {
    if (!data?.canRemove || selected) return;

    const target = getTarget(data);

    await run(`remove:${kind}`, async () => {
      const approved = await confirm({
        title: 'Remove this document?',
        description:
          'The saved image will be removed from your verification draft.',
        variant: 'danger',
        confirmLabel: 'Remove document',
        cancelLabel: 'Keep document',
      });

      if (!approved) return;

      await remove({
        ...target,
        kind,
      });

      notify({
        type: 'success',
        title: 'Document removed',
      });
    });
  }

  if (data === undefined) {
    return <LiquidSkeleton className='h-64 rounded-[26px]' />;
  }

  if (data === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Document information is unavailable.
      </p>
    );
  }

  const staleSelection =
    selected !== null &&
    (selected.target.applicationId !== data.applicationId ||
      selected.target.expectedRevision !== data.documentRevision ||
      selected.target.expectedProfileRevision !== data.profileRevision);

  const hasBack = data.documents.some(
    (document) => document.kind === 'identity_back',
  );

  const slots: {
    kind: UploadKind;
    label: string;
    description: string;
  }[] = [
    {
      kind: 'identity_front',
      label:
        data.documentType === 'passport'
          ? 'Passport identity information page'
          : 'Front of identity document',
      description: 'Keep the entire document and all relevant details visible.',
    },
  ];

  if (data.documentType !== 'passport' || hasBack) {
    slots.push({
      kind: 'identity_back',
      label: 'Back of identity document',
      description: 'Provide a clear image of the reverse side.',
    });
  }

  slots.push({
    kind: 'proof_of_address',
    label: 'Proof of address',
    description:
      'Provide synthetic residential evidence showing a name and address.',
  });

  const savedConfiguration =
    data.documentType !== null && data.issuingCountry.length > 0;

  return (
    <section
      aria-labelledby='documents-heading'
      aria-busy={busy}
      className='space-y-5'>
      <div className={cardClassName}>
        <div className='flex items-center gap-3'>
          <div className='flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-light text-primary'>
            <IdCard size={24} aria-hidden='true' />
          </div>

          <div>
            <h2 id='documents-heading' className='text-lg font-semibold'>
              Identity documents
            </h2>

            <p className='mt-1 text-xs text-muted'>
              Select the evidence for your verification draft.
            </p>
          </div>
        </div>

        <div className='mt-6'>
          <DocumentConfiguration
            key={`${data.applicationId}:${data.documentType}:${data.issuingCountry}`}
            data={data}
            disabled={busy || selected !== null}
            onSave={saveConfiguration}
          />
        </div>
      </div>

      {!data.canUpload && (
        <p
          role='status'
          className='rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
          {!data.snapshotCurrent
            ? 'Your personal information has changed. Remove the old evidence before refreshing your draft.'
            : !data.uploadsEnabled
              ? 'Document uploads are disabled.'
              : 'This application is not currently eligible for document uploads.'}
        </p>
      )}

      <div className={cardClassName}>
        <h2 className='text-lg font-semibold'>Required evidence</h2>

        <p className='mt-2 text-xs leading-relaxed text-muted'>
          Save each required image separately. Uploaded images have not yet been
          verified.
        </p>

        <div className='mt-5 space-y-4'>
          {slots.map((slot) => {
            const saved = data.documents.find(
              (document) => document.kind === slot.kind,
            );

            const selectable =
              data.canUpload &&
              savedConfiguration &&
              !busy &&
              !(
                data.documentType === 'passport' &&
                slot.kind === 'identity_back'
              );

            return (
              <article
                key={slot.kind}
                className='rounded-[22px] border border-border p-4 sm:p-5'>
                <div className='flex items-start gap-3'>
                  <div
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                      saved
                        ? 'bg-emerald-50 text-emerald-600'
                        : 'bg-primary-light text-primary'
                    }`}>
                    {saved ? (
                      <FileCheck2 size={21} aria-hidden='true' />
                    ) : (
                      <ImagePlus size={21} aria-hidden='true' />
                    )}
                  </div>

                  <div className='min-w-0 flex-1'>
                    <h3 className='text-sm font-semibold'>{slot.label}</h3>

                    <p className='mt-1 text-xs leading-relaxed text-muted'>
                      {slot.description}
                    </p>

                    <p
                      className={`mt-2 text-[11px] font-medium ${
                        saved ? 'text-emerald-700' : 'text-muted'
                      }`}>
                      {saved
                        ? `Image saved · ${Math.ceil(saved.sizeBytes / 1024)} KiB`
                        : 'Image required'}
                    </p>
                  </div>
                </div>

                <div className='mt-4 flex flex-wrap gap-2'>
                  <label
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-primary-light px-4 py-3 text-xs font-semibold text-primary focus-within:ring-2 focus-within:ring-primary ${
                      selectable
                        ? 'cursor-pointer hover:bg-indigo-100'
                        : 'cursor-not-allowed opacity-50'
                    }`}>
                    <Upload size={15} aria-hidden='true' />

                    {saved ? 'Choose replacement' : 'Choose image'}

                    <input
                      type='file'
                      accept='image/jpeg,image/png,image/webp'
                      aria-label={`Choose ${slot.label}`}
                      disabled={!selectable}
                      className='sr-only'
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = '';
                        chooseFile(slot.kind, file);
                      }}
                    />
                  </label>

                  {saved && data.canRemove && (
                    <LiquidButton
                      variant='secondary'
                      loading={pending === `remove:${slot.kind}`}
                      loadingLabel='Removing...'
                      disabled={busy || selected !== null}
                      onClick={() => handleRemove(slot.kind)}
                      className='text-red-600'>
                      <Trash2 size={15} aria-hidden='true' />
                      Remove
                    </LiquidButton>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <p className='mt-4 text-[11px] text-muted'>
          JPEG, PNG or WebP · Up to 3 MiB per image. PDF documents are not
          supported in this version.
        </p>
      </div>

      {selected && (
        <div className={cardClassName}>
          <div className='flex items-center justify-between gap-3'>
            <div>
              <h2 className='text-lg font-semibold'>Document preview</h2>

              <p className='mt-1 text-xs text-muted'>
                {slots.find((slot) => slot.kind === selected.target.kind)
                  ?.label ?? 'Selected image'}
              </p>
            </div>

            <button
              type='button'
              aria-label='Discard selected image'
              disabled={busy}
              onClick={discardSelection}
              className='flex size-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-muted hover:bg-gray-200'>
              <X size={19} aria-hidden='true' />
            </button>
          </div>

          <div className='mt-4 overflow-hidden rounded-2xl border border-border bg-surface p-2'>
            <Image
              src={selected.preview}
              alt='Selected identity evidence preview'
              width={640}
              height={420}
              unoptimized
              className='max-h-[440px] w-full object-contain'
              onError={() => {
                discardSelection();
                setError('The selected image could not be previewed.');
              }}
            />
          </div>

          <label className='mt-5 flex items-start gap-3 rounded-2xl border border-border p-4'>
            <input
              type='checkbox'
              checked={acknowledged}
              disabled={busy}
              onChange={(event) => setAcknowledged(event.target.checked)}
              className='mt-0.5 size-4 shrink-0 accent-indigo-500'
            />

            <span className='text-xs leading-relaxed'>
              I confirm that this is synthetic test evidence and not a real
              identity or address document.
            </span>
          </label>

          {staleSelection && (
            <p className='mt-3 text-xs text-amber-700'>
              Your application changed. Discard this selection and choose the
              image again.
            </p>
          )}

          <LiquidButton
            loading={pending === 'upload'}
            loadingLabel='Validating and saving...'
            disabled={
              busy || !acknowledged || staleSelection || !data.canUpload
            }
            onClick={handleUpload}
            className='mt-5 w-full'>
            <Upload size={17} aria-hidden='true' />
            Save document image
          </LiquidButton>
        </div>
      )}

      {error && (
        <p
          role='alert'
          className='rounded-2xl border border-red-100 bg-red-50 p-4 text-xs leading-relaxed text-red-700'>
          {error}
        </p>
      )}

      <div className={cardClassName}>
        <h2 className='text-lg font-semibold'>Evidence progress</h2>

        <div className='mt-4 space-y-3'>
          {[
            {
              label: 'Identity document images',
              complete: data.identityComplete,
            },
            {
              label: 'Proof of address image',
              complete: data.addressComplete,
            },
          ].map((item) => (
            <div key={item.label} className='flex items-center gap-3'>
              {item.complete ? (
                <CheckCircle2
                  size={20}
                  className='shrink-0 text-emerald-600'
                  aria-hidden='true'
                />
              ) : (
                <Circle
                  size={20}
                  className='shrink-0 text-gray-300'
                  aria-hidden='true'
                />
              )}

              <span className='flex-1 text-sm'>{item.label}</span>

              <span className='text-xs text-muted'>
                {item.complete ? 'Saved' : 'Required'}
              </span>
            </div>
          ))}
        </div>

        <div className='mt-5 flex items-start gap-2 rounded-2xl bg-primary-light/60 p-4'>
          <ShieldCheck
            size={20}
            className='shrink-0 text-primary'
            aria-hidden='true'
          />

          <p className='text-xs leading-relaxed text-muted'>
            {data.documentsComplete && data.snapshotCurrent
              ? 'All required document images are saved. Verification selfie submission is the next stage.'
              : 'Complete the required evidence for your current identity snapshot.'}{' '}
            Your application has not been approved.
          </p>
        </div>
      </div>
    </section>
  );
}
