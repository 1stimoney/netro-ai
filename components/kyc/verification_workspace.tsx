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
  IdCard,
  ClipboardCheck,
  CheckCircle2,
  Circle,
  LockKeyhole,
  ShieldCheck,
  Info,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

import { useConfirm } from '@/components/liquid/liquid-confirm';

import { getVerificationStatusLabel } from './verification_status';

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
    'This draft contains evidence and cannot be refreshed automatically.',
};

export default function VerificationWorkspace() {
  const { notify } = useLiquid();
  const { confirm } = useConfirm();

  const verification = useQuery(api.kyc.applications.current, {});

  const prepareDraft = useMutation(api.kyc.applications.prepareDraft);

  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const inFlight = useRef(false);

  // Confirm and prepare a verification draft.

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
          ? 'Your draft will use your latest saved personal information. No documents have been attached to this draft.'
          : 'A verification draft will be created using your saved name, date of birth and residential information. Use synthetic information in this development environment.',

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
            : result.outcome === 'existing'
              ? 'Verification draft is ready'
              : 'Verification draft created',

        message:
          'Your identity information has been prepared. No application has been submitted for review.',
      });
    } catch {
      const message =
        'Your verification draft could not be confirmed. Check the current application status before retrying.';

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

  // Loading state.

  if (verification === undefined) {
    return (
      <section
        aria-busy='true'
        aria-label='Loading identity verification'
        className='mx-auto max-w-[880px] space-y-6'>
        <LiquidSkeleton className='h-4 w-32' />
        <LiquidSkeleton className='h-10 w-64 max-w-full' />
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
          ? 'Development country policy is unavailable.'
          : eligibility.countryAllowed
            ? 'Country matches the development allowlist.'
            : 'Country is not enabled in the development allowlist.',
      complete: eligibility.enabled && eligibility.countryAllowed,
      icon: Globe,
    },
  ];

  const draftReady = status === 'draft' && snapshotCurrent === true;

  const verificationSteps = [
    {
      title: 'Personal information',
      description: draftReady
        ? 'Your identity snapshot is prepared.'
        : 'Prepare your saved identity information.',
      complete: draftReady,
      icon: Fingerprint,
    },
    {
      title: 'Government-issued identity document',
      description: 'Document uploads will be enabled separately.',
      complete: false,
      icon: IdCard,
    },
    {
      title: 'Verification selfie',
      description: 'Selfie submission is not available yet.',
      complete: false,
      icon: ScanFace,
    },
    {
      title: 'Review and submission',
      description: 'Application submission and review are not enabled.',
      complete: false,
      icon: ClipboardCheck,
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

      {/* Introduction */}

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
          Prepare your account for the Netro AI identity verification process.
        </p>
      </div>

      {/* Live application status */}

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
          {draftReady
            ? 'Your draft has been created. Document submission is the next stage.'
            : snapshotCurrent === false
              ? 'Your saved identity information no longer matches the application snapshot.'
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

      {/* Preliminary requirements */}

      <section aria-labelledby='requirements-heading' className={cardClassName}>
        <h2 id='requirements-heading' className='text-lg font-semibold'>
          Verification requirements
        </h2>

        <p className='mt-2 text-xs text-muted'>
          These are preliminary development checks, not proof of identity or
          financial eligibility.
        </p>

        <ul className='mt-5 divide-y divide-border/70'>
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
                  <Icon size={21} strokeWidth={1.7} aria-hidden='true' />
                </div>

                <div className='min-w-0 flex-1'>
                  <h3 className='text-sm font-medium'>{requirement.title}</h3>

                  <p className='mt-1 text-xs leading-relaxed text-muted'>
                    {requirement.description}
                  </p>

                  <span
                    className={`mt-2 inline-block text-[11px] font-medium ${
                      requirement.complete ? 'text-emerald-700' : 'text-muted'
                    }`}>
                    {requirement.complete ? 'Satisfied' : 'Not satisfied'}
                  </span>
                </div>

                {requirement.complete ? (
                  <CheckCircle2
                    size={20}
                    aria-hidden='true'
                    className='shrink-0 text-emerald-600'
                  />
                ) : (
                  <Circle
                    size={20}
                    aria-hidden='true'
                    className='shrink-0 text-gray-300'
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

      {/* Verification workflow */}

      <section aria-labelledby='steps-heading' className={cardClassName}>
        <h2 id='steps-heading' className='text-lg font-semibold'>
          Verification process
        </h2>

        <p className='mt-2 text-xs leading-relaxed text-muted'>
          Complete each stage before your application can be reviewed.
        </p>

        <ul className='mt-5 divide-y divide-border/70'>
          {verificationSteps.map((step, index) => {
            const Icon = step.icon;

            return (
              <li key={step.title} className='flex items-start gap-3 py-4'>
                <div className='flex size-11 shrink-0 items-center justify-center rounded-[15px] bg-primary-light text-primary'>
                  <Icon size={21} strokeWidth={1.7} aria-hidden='true' />
                </div>

                <div className='min-w-0 flex-1'>
                  <h3 className='text-sm font-medium'>{step.title}</h3>

                  <p className='mt-1 text-xs leading-relaxed text-muted'>
                    {step.description}
                  </p>
                </div>

                {step.complete ? (
                  <CheckCircle2
                    size={20}
                    aria-label='Complete'
                    className='shrink-0 text-emerald-600'
                  />
                ) : index === 0 ? (
                  <Circle
                    size={20}
                    aria-label='Incomplete'
                    className='shrink-0 text-gray-300'
                  />
                ) : (
                  <LockKeyhole
                    size={16}
                    aria-label='Not yet available'
                    className='shrink-0 text-gray-400'
                  />
                )}
              </li>
            );
          })}
        </ul>

        {/* Service and stale application notices */}

        {!eligibility.enabled && (
          <p
            role='status'
            className='mt-4 rounded-2xl border border-border bg-surface p-4 text-xs text-muted'>
            Verification preparation is disabled in this environment.
          </p>
        )}

        {snapshotCurrent === false && (hasEvidence || status !== 'draft') && (
          <p
            role='status'
            className='mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
            Your identity information has changed. This application requires a
            controlled review or re-verification process. It cannot be refreshed
            here.
          </p>
        )}

        {error && (
          <p
            role='alert'
            className='mt-4 rounded-2xl border border-red-100 bg-red-50 p-4 text-xs leading-relaxed text-red-700'>
            {error}
          </p>
        )}

        {canPrepareDraft ? (
          <LiquidButton
            loading={pending}
            loadingLabel='Preparing verification...'
            disabled={pending}
            onClick={handlePrepareDraft}
            className='mt-5 w-full'>
            {application ? 'Refresh verification draft' : 'Begin verification'}

            <ArrowRight size={17} aria-hidden='true' />
          </LiquidButton>
        ) : draftReady ? (
          <div className='mt-5 rounded-2xl bg-primary-light/60 p-4'>
            <p className='text-sm font-semibold text-primary'>
              Your verification draft is ready.
            </p>

            <p className='mt-1 text-xs leading-relaxed text-muted'>
              Identity document submission is not enabled yet.
            </p>
          </div>
        ) : null}
      </section>

      {/* Privacy and development notice */}

      <div className='flex items-start gap-3 rounded-[22px] border border-indigo-100 bg-primary-light/60 p-5'>
        <ShieldCheck
          size={23}
          aria-hidden='true'
          className='shrink-0 text-primary'
        />

        <div>
          <h2 className='text-sm font-semibold'>Identity information</h2>

          <p className='mt-2 text-xs leading-relaxed text-muted'>
            Your identity information is stored separately from your ordinary
            profile photograph. Preparing a draft does not approve your KYC or
            activate financial services.
          </p>
        </div>
      </div>

      <div className='flex items-start gap-2 text-xs leading-relaxed text-muted'>
        <Info size={16} aria-hidden='true' className='mt-0.5 shrink-0' />
        Development environment. Use synthetic identity information only.
      </div>
    </section>
  );
}
