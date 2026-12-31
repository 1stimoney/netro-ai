'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';

import { useMutation, useQuery } from 'convex/react';

import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ScanFace,
  Fingerprint,
  UserRoundCheck,
  CalendarDays,
  Globe,
  ClipboardCheck,
  CheckCircle2,
  Circle,
  LockKeyhole,
  ShieldCheck,
  IdCard,
  Check,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

import { getVerificationStatusLabel } from './verification_status';

import DocumentSubmission from './document_submission';
import SelfieSubmission from './selfie_submission';

const cardClassName =
  'glass-card rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

const preparationErrors = {
  service_unavailable: 'Verification preparation is currently disabled.',

  not_eligible: 'You must satisfy the preliminary verification requirements.',

  profile_changed:
    'Your personal information changed. Review your latest details and try again.',

  application_locked:
    'Your existing application cannot be modified through draft preparation.',

  application_has_evidence:
    'Remove existing draft evidence before refreshing your identity information.',
};

// Verification progress indicator.

function VerificationProgress({
  snapshotComplete,
  documentsComplete,
  selfieComplete,
}: {
  snapshotComplete: boolean;
  documentsComplete: boolean;
  selfieComplete: boolean;
}) {
  const steps = [
    {
      label: 'Profile',
      complete: snapshotComplete,
      icon: Fingerprint,
    },
    {
      label: 'Documents',
      complete: documentsComplete,
      icon: IdCard,
    },
    {
      label: 'Selfie',
      complete: selfieComplete,
      icon: ScanFace,
    },
    {
      label: 'Submit',
      complete: false,
      icon: ClipboardCheck,
    },
  ];

  const completed = steps.filter((step) => step.complete).length;

  const activeIndex = steps.findIndex((step) => !step.complete);

  const percentage = completed * 25;

  return (
    <section
      aria-label='Verification preparation progress'
      className={cardClassName}>
      <div className='flex items-center justify-between gap-3'>
        <div>
          <h2 className='text-sm font-semibold'>Verification progress</h2>

          <p className='mt-1 text-[11px] text-muted'>
            {completed} of 4 preparation stages complete
          </p>
        </div>

        <span className='text-2xl font-semibold tracking-tight text-primary tabular-nums'>
          {percentage}%
        </span>
      </div>

      <div
        role='progressbar'
        aria-label='Verification preparation'
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
        className='mt-4 h-2 overflow-hidden rounded-full bg-indigo-100'>
        <div
          className='h-full rounded-full bg-primary transition-all duration-500 motion-reduce:transition-none'
          style={{ width: `${percentage}%` }}
        />
      </div>

      <ol className='mt-5 grid grid-cols-4 gap-1 sm:gap-3'>
        {steps.map((step, index) => {
          const Icon = step.icon;
          const active = index === activeIndex;

          return (
            <li
              key={step.label}
              aria-current={active ? 'step' : undefined}
              className='flex min-w-0 flex-col items-center gap-2 text-center'>
              <div
                className={`flex size-10 items-center justify-center rounded-[14px] sm:size-12 ${
                  step.complete
                    ? 'bg-emerald-50 text-emerald-600'
                    : active
                      ? 'bg-primary text-white'
                      : 'bg-gray-100 text-gray-400'
                }`}>
                {step.complete ? (
                  <Check size={20} aria-hidden='true' />
                ) : (
                  <Icon size={20} aria-hidden='true' />
                )}
              </div>

              <span
                className={`text-[10px] font-medium sm:text-xs ${
                  active ? 'text-primary' : 'text-muted'
                }`}>
                {step.label}
              </span>

              <span className='sr-only'>
                {step.complete ? 'Complete' : 'Incomplete'}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Main verification workspace.

export default function VerificationWorkspace() {
  const { notify } = useLiquid();
  const confirm = useConfirm();

  const verification = useQuery(api.kyc.applications.current, {});

  const evidence = useQuery(
    api.kyc.selfie.current,
    verification?.application ? {} : 'skip',
  );

  const prepareDraft = useMutation(api.kyc.applications.prepareDraft);

  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const inFlight = useRef(false);

  async function handlePrepareDraft() {
    if (inFlight.current || !verification?.canPrepareDraft) {
      return;
    }

    const expectedRevision = verification.profileRevision;
    const refreshing = verification.application !== null;

    inFlight.current = true;

    setPending(true);
    setError('');

    try {
      const approved = await confirm({
        title: refreshing
          ? 'Refresh verification draft?'
          : 'Begin identity verification?',

        description: refreshing
          ? 'Your empty draft will use your latest saved personal information.'
          : 'A draft will be created using your saved identity information. Use synthetic information during development.',

        variant: 'default',

        confirmLabel: refreshing ? 'Refresh draft' : 'Begin verification',

        cancelLabel: 'Cancel',
      });

      if (!approved) return;

      const result = await prepareDraft({
        expectedRevision,
      });

      if (!result.ok) {
        const message = preparationErrors[result.reason];

        setError(message);

        notify({
          type: 'error',
          title: 'Unable to prepare verification',
          message,
          durationMs: 6500,
        });

        return;
      }

      notify({
        type: 'success',

        title:
          result.outcome === 'refreshed'
            ? 'Verification draft updated'
            : 'Verification draft is ready',

        message: 'Prepare your required document and selfie evidence.',
      });
    } catch {
      const message =
        'Your draft could not be confirmed. Check your current application status before retrying.';

      setError(message);

      notify({
        type: 'error',
        title: 'Verification unavailable',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (verification === undefined) {
    return (
      <section
        aria-busy='true'
        aria-label='Loading identity verification'
        className='mx-auto max-w-[880px] space-y-6'>
        <LiquidSkeleton className='h-4 w-32' />
        <LiquidSkeleton className='h-10 w-64 max-w-full' />
        <LiquidSkeleton className='h-40 rounded-[26px]' />
        <LiquidSkeleton className='h-64 rounded-[26px]' />
        <LiquidSkeleton className='h-80 rounded-[26px]' />
      </section>
    );
  }

  if (verification === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Your verification information is unavailable.
      </p>
    );
  }

  const {
    eligibility,
    snapshotCurrent,
    application,
    status,
    hasEvidence,
    canPrepareDraft,
  } = verification;

  const statusLabel = getVerificationStatusLabel(status, snapshotCurrent);

  const draftReady = status === 'draft' && snapshotCurrent === true;

  const evidenceMatches =
    evidence != null &&
    evidence.applicationId === application?.id &&
    evidence.profileRevision === verification.profileRevision &&
    evidence.snapshotCurrent;

  const documentsComplete =
    draftReady && evidenceMatches && evidence.documentsComplete;

  const selfieComplete =
    documentsComplete && evidence != null && evidence.selfie !== null;

  const readyForFutureSubmission =
    draftReady && eligibility.eligible && documentsComplete && selfieComplete;

  const requirements = [
    {
      title: 'Complete personal information',
      description: eligibility.profileComplete
        ? 'All required profile information is available.'
        : 'Complete your personal information and email verification.',
      complete: eligibility.profileComplete,
      icon: UserRoundCheck,
    },
    {
      title: `Minimum age of ${eligibility.minimumAge}`,

      description: !eligibility.birthDateProvided
        ? 'A valid date of birth is required.'
        : eligibility.minimumAgeMet
          ? 'Preliminary age requirement satisfied.'
          : 'Preliminary age requirement not satisfied.',

      complete: eligibility.minimumAgeMet,
      icon: CalendarDays,
    },
    {
      title: 'Supported country of residence',

      description: !eligibility.countryProvided
        ? 'Provide your country of residence.'
        : !eligibility.enabled
          ? 'Development country policy unavailable.'
          : eligibility.countryAllowed
            ? 'Country matches the development allowlist.'
            : 'Country is not enabled in the development allowlist.',

      complete: eligibility.enabled && eligibility.countryAllowed,

      icon: Globe,
    },
  ];

  return (
    <section
      aria-labelledby='verification-heading'
      className='netro-reveal mx-auto w-full min-w-0 max-w-[880px] space-y-6'>
      <Link
        href='/profile'
        prefetch={false}
        className='inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-primary'>
        <ArrowLeft size={16} aria-hidden='true' />
        Back to profile
      </Link>

      {/* Page introduction */}

      <div>
        <div className='flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <ScanFace size={28} strokeWidth={1.6} aria-hidden='true' />
        </div>

        <h1
          id='verification-heading'
          className='mt-5 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
          Verify your identity.
        </h1>

        <p className='mt-3 max-w-xl text-sm leading-relaxed text-muted'>
          Prepare your personal information and supporting evidence for identity
          verification.
        </p>
      </div>

      {/* Backend-controlled progress */}

      {application && evidence === undefined ? (
        <LiquidSkeleton className='h-40 rounded-[26px]' />
      ) : (
        <VerificationProgress
          snapshotComplete={draftReady}
          documentsComplete={documentsComplete}
          selfieComplete={selfieComplete}
        />
      )}

      {/* Application status */}

      <section
        aria-labelledby='application-heading'
        className={`${cardClassName} relative isolate overflow-hidden`}>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute -right-16 -top-20 -z-10 size-56 rounded-full bg-indigo-100/70 blur-[70px]'
        />

        <p className='text-xs font-medium text-primary'>Verification status</p>

        <h2
          id='application-heading'
          className='mt-2 text-[25px] font-semibold tracking-tight'>
          {statusLabel}
        </h2>

        <p className='mt-2 text-xs leading-relaxed text-muted'>
          {readyForFutureSubmission
            ? 'Your required evidence is saved. Final submission will be available in a future update.'
            : draftReady
              ? 'Your identity snapshot is prepared. Complete the required document and selfie evidence.'
              : snapshotCurrent === false
                ? 'Your saved personal information no longer matches the application snapshot.'
                : application
                  ? 'Your existing application is recorded in the verification system.'
                  : 'You have not created a verification application yet.'}
        </p>

        {application && (
          <p className='mt-4 text-[11px] text-muted'>
            Created{' '}
            {new Intl.DateTimeFormat('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: 'UTC',
            }).format(new Date(application.createdAt))}
          </p>
        )}
      </section>

      {/* Preliminary eligibility */}

      <section aria-labelledby='requirements-heading' className={cardClassName}>
        <h2 id='requirements-heading' className='text-lg font-semibold'>
          Verification requirements
        </h2>

        <p className='mt-2 text-xs text-muted'>
          Preliminary development checks are not proof of identity or financial
          eligibility.
        </p>

        <ul className='mt-4 divide-y divide-border/70'>
          {requirements.map((requirement) => {
            const Icon = requirement.icon;

            return (
              <li
                key={requirement.title}
                className='flex items-start gap-3 py-4'>
                <div
                  className={`flex size-11 shrink-0 items-center justify-center rounded-[15px] ${
                    requirement.complete
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-gray-100 text-muted'
                  }`}>
                  <Icon size={21} aria-hidden='true' />
                </div>

                <div className='min-w-0 flex-1'>
                  <h3 className='text-sm font-medium'>{requirement.title}</h3>

                  <p className='mt-1 text-xs leading-relaxed text-muted'>
                    {requirement.description}
                  </p>

                  <p
                    className={`mt-1 text-[11px] font-medium ${
                      requirement.complete ? 'text-emerald-700' : 'text-muted'
                    }`}>
                    {requirement.complete ? 'Satisfied' : 'Not satisfied'}
                  </p>
                </div>

                {requirement.complete ? (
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
              </li>
            );
          })}
        </ul>

        {!eligibility.profileComplete && (
          <Link
            href='/profile/personal-information'
            prefetch={false}
            className='mt-3 inline-flex items-center gap-2 text-xs font-semibold text-primary'>
            Complete personal information
            <ArrowUpRight size={15} aria-hidden='true' />
          </Link>
        )}
      </section>

      {/* Identity snapshot preparation */}

      <section aria-labelledby='snapshot-heading' className={cardClassName}>
        <div className='flex items-start gap-3'>
          <div className='flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-light text-primary'>
            <Fingerprint size={23} aria-hidden='true' />
          </div>

          <div className='min-w-0 flex-1'>
            <h2 id='snapshot-heading' className='text-sm font-semibold'>
              Personal information snapshot
            </h2>

            <p className='mt-1 text-xs leading-relaxed text-muted'>
              {draftReady
                ? 'Your current personal information is attached to your verification draft.'
                : 'Prepare your saved identity details before uploading evidence.'}
            </p>
          </div>

          {draftReady && (
            <CheckCircle2
              size={21}
              className='shrink-0 text-emerald-600'
              aria-label='Snapshot prepared'
            />
          )}
        </div>

        {!eligibility.enabled && (
          <p
            role='status'
            className='mt-4 rounded-2xl bg-surface p-4 text-xs text-muted'>
            Verification preparation is disabled.
          </p>
        )}

        {snapshotCurrent === false && (hasEvidence || status !== 'draft') && (
          <p
            role='status'
            className='mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
            {status === 'draft'
              ? 'Remove all existing documents and selfie evidence before refreshing your personal information.'
              : 'Your application requires a controlled review or re-verification process.'}
          </p>
        )}

        {error && (
          <p
            role='alert'
            className='mt-4 rounded-2xl border border-red-100 bg-red-50 p-4 text-xs text-red-700'>
            {error}
          </p>
        )}

        {canPrepareDraft && (
          <LiquidButton
            loading={pending}
            loadingLabel='Preparing verification...'
            disabled={pending}
            onClick={handlePrepareDraft}
            className='mt-5 w-full'>
            {application ? 'Refresh verification draft' : 'Begin verification'}

            <ArrowRight size={17} aria-hidden='true' />
          </LiquidButton>
        )}
      </section>

      {/* Identity documents and address evidence */}

      {status === 'draft' && application && (
        <DocumentSubmission key={application.id} />
      )}

      {/* Verification selfie */}

      {status === 'draft' && application && (
        <SelfieSubmission key={application.id} />
      )}

      {/* Final submission — Phase 6.8 */}

      <section aria-labelledby='submission-heading' className={cardClassName}>
        <div className='flex items-start gap-3'>
          <div
            className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${
              readyForFutureSubmission
                ? 'bg-primary-light text-primary'
                : 'bg-gray-100 text-muted'
            }`}>
            <ClipboardCheck size={23} aria-hidden='true' />
          </div>

          <div className='min-w-0 flex-1'>
            <h2 id='submission-heading' className='text-sm font-semibold'>
              Review and submit
            </h2>

            <p className='mt-2 text-xs leading-relaxed text-muted'>
              {readyForFutureSubmission
                ? 'All required preparation evidence is saved. Your application is ready for the upcoming submission stage.'
                : 'Complete the required personal information, documents and selfie before submitting your application.'}
            </p>
          </div>

          <LockKeyhole
            size={17}
            className='shrink-0 text-gray-400'
            aria-label='Submission not yet available'
          />
        </div>

        <LiquidButton disabled className='mt-5 w-full'>
          Submit for verification
          <LockKeyhole size={15} aria-hidden='true' />
        </LiquidButton>

        <p className='mt-3 text-center text-[11px] text-muted'>
          Application submission is not enabled yet.
        </p>
      </section>

      {/* Development data notice */}

      <div className='flex items-start gap-3 rounded-[22px] border border-indigo-100 bg-primary-light/60 p-5'>
        <ShieldCheck
          size={23}
          className='shrink-0 text-primary'
          aria-hidden='true'
        />

        <div>
          <h2 className='text-sm font-semibold'>
            Development verification environment
          </h2>

          <p className='mt-2 text-xs leading-relaxed text-muted'>
            Use synthetic personal information, document images and facial
            illustrations only. Saving evidence does not verify your identity,
            submit your application for review or activate financial services.
          </p>
        </div>
      </div>
    </section>
  );
}
