'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation } from 'convex/react';
import { ConvexError } from 'convex/values';
import type { FunctionReturnType } from 'convex/server';

import {
  ClipboardCheck,
  CheckCircle2,
  Circle,
  FileCheck2,
  LockKeyhole,
  ArrowRight,
  ShieldCheck,
  Bell,
  Clock3,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidButton } from '@/components/liquid/liquid-loading';
import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

import { getVerificationStatusLabel } from './verification_status';

type SubmissionData = NonNullable<
  FunctionReturnType<typeof api.kyc.submission.current>
>;

const cardClassName =
  'glass-card rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

const documentLabels = {
  national_id: 'National ID',
  passport: 'International passport',
  drivers_license: "Driver's license",
};

const evidenceLabels = {
  identity_front: 'Identity document front / identity page',
  identity_back: 'Identity document reverse side',
  proof_of_address: 'Proof of address',
  selfie: 'Verification selfie',
};

function formatDate(timestamp: number) {
  return (
    new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(new Date(timestamp)) + ' UTC'
  );
}

function InformationRow({ label, value }: { label: string; value: string }) {
  return (
    <div className='grid gap-1 py-3 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4'>
      <dt className='text-xs text-muted'>{label}</dt>
      <dd className='min-w-0 text-sm font-medium [overflow-wrap:anywhere] sm:text-right'>
        {value}
      </dd>
    </div>
  );
}

// Review the saved identity snapshot.

function IdentitySummary({ data }: { data: SubmissionData }) {
  const snapshot = data.identitySnapshot;
  const details = snapshot.details;

  const address = [
    details.addressLine1,
    details.addressLine2,
    details.city,
    details.region,
    details.postalCode,
    details.country,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <details className='rounded-2xl border border-border bg-surface/50 p-4'>
      <summary className='cursor-pointer text-sm font-semibold'>
        Review saved identity information
      </summary>

      <dl className='mt-3 divide-y divide-border/70'>
        <InformationRow
          label='Full name'
          value={`${snapshot.firstName} ${snapshot.lastName}`}
        />

        <InformationRow label='Email' value={snapshot.email} />

        <InformationRow label='Date of birth' value={details.dateOfBirth} />

        <InformationRow
          label='Gender'
          value={
            details.gender ? details.gender.replace(/_/g, ' ') : 'Not provided'
          }
        />

        <InformationRow label='Residential address' value={address} />

        <InformationRow
          label='Document type'
          value={
            data.documentType
              ? documentLabels[data.documentType]
              : 'Not selected'
          }
        />

        <InformationRow
          label='Issuing country'
          value={data.issuingCountry ?? 'Not provided'}
        />
      </dl>
    </details>
  );
}

// Final submission form.

function SubmissionForm({ data }: { data: SubmissionData }) {
  const { notify } = useLiquid();
  const confirm = useConfirm();

  const submit = useMutation(api.kyc.submission.submit);

  const [acknowledged, setAcknowledged] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const inFlight = useRef(false);

  async function handleSubmit() {
    if (inFlight.current || !acknowledged || !data.ready) {
      return;
    }

    inFlight.current = true;
    setPending(true);
    setError('');

    try {
      const approved = await confirm({
        title: 'Submit verification application?',
        description:
          'Your submitted identity snapshot and evidence will be locked against ordinary edits. This is a development submission, not identity approval.',
        variant: 'default',
        confirmLabel: 'Submit application',
        cancelLabel: 'Keep reviewing',
      });

      if (!approved) return;

      const result = await submit({
        applicationId: data.applicationId,
        expectedProfileRevision: data.profileRevision,
        expectedDocumentRevision: data.documentRevision,
        syntheticAcknowledged: true,
      });

      notify({
        type: 'success',
        title:
          result.outcome === 'already_submitted'
            ? 'Application already submitted'
            : 'Verification application submitted',
        message: 'Your development application has been recorded successfully.',
      });
    } catch (error) {
      const message =
        error instanceof ConvexError && typeof error.data === 'string'
          ? error.data
          : 'Submission could not be confirmed. Check your application status before retrying.';

      setError(message);

      notify({
        type: 'error',
        title: 'Unable to confirm submission',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const requirements = [
    {
      label: 'Current identity information',
      complete: data.snapshotCurrent,
      status: data.snapshotCurrent ? 'Ready' : 'Required',
    },
    {
      label: 'Preliminary eligibility',
      complete: data.eligible,
      status: data.eligible ? 'Ready' : 'Required',
    },
    {
      label: 'Document configuration',
      complete: data.configurationComplete,
      status: data.configurationComplete ? 'Ready' : 'Required',
    },
    ...data.evidence.map((item) => ({
      label: evidenceLabels[item.kind],
      complete: item.valid,
      status: item.valid ? 'Ready' : (item.reason ?? 'Validation failed'),
    })),
  ];

  return (
    <section
      id='application-submission'
      aria-labelledby='submission-heading'
      aria-busy={pending}
      className={`${cardClassName} scroll-mt-28 space-y-5`}>
      <div className='flex items-start gap-3'>
        <div className='flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-light text-primary'>
          <ClipboardCheck size={25} aria-hidden='true' />
        </div>

        <div>
          <h2 id='submission-heading' className='text-lg font-semibold'>
            Review and submit
          </h2>

          <p className='mt-1 text-xs leading-relaxed text-muted'>
            Review your saved identity snapshot and evidence status before final
            submission.
          </p>
        </div>
      </div>

      <IdentitySummary data={data} />

      <ul className='divide-y divide-border/70 rounded-2xl border border-border px-4'>
        {requirements.map((item) => (
          <li key={item.label} className='flex items-center gap-3 py-4'>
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

            <span className='min-w-0 flex-1 text-xs font-medium'>
              {item.label}
            </span>

            <span
              className={`max-w-[45%] text-right text-[11px] ${
                item.complete ? 'text-emerald-700' : 'text-amber-700'
              }`}>
              {item.status}
            </span>
          </li>
        ))}
      </ul>

      {!data.enabled && (
        <p
          role='status'
          className='rounded-2xl bg-surface p-4 text-xs text-muted'>
          Application submission is disabled.
        </p>
      )}

      {!data.snapshotCurrent && (
        <p
          role='status'
          className='rounded-2xl bg-amber-50 p-4 text-xs text-amber-800'>
          Your identity snapshot is outdated. Remove existing evidence and
          refresh the draft.
        </p>
      )}

      <label className='flex items-start gap-3 rounded-2xl border border-border p-4'>
        <input
          type='checkbox'
          checked={acknowledged}
          disabled={pending || !data.ready}
          onChange={(event) => setAcknowledged(event.target.checked)}
          className='mt-0.5 size-4 shrink-0 accent-indigo-500'
        />

        <span className='text-xs leading-relaxed'>
          I have reviewed this application and confirm that the personal
          information, documents and selfie are synthetic development test data.
        </span>
      </label>

      {error && (
        <p
          role='alert'
          className='rounded-2xl bg-red-50 p-4 text-xs text-red-700'>
          {error}
        </p>
      )}

      <LiquidButton
        loading={pending}
        loadingLabel='Submitting application...'
        disabled={pending || !acknowledged || !data.ready}
        onClick={handleSubmit}
        className='w-full'>
        Submit for verification
        <ArrowRight size={17} aria-hidden='true' />
      </LiquidButton>

      <div className='flex items-start gap-2 text-[11px] leading-relaxed text-muted'>
        <LockKeyhole
          size={15}
          className='shrink-0 text-primary'
          aria-hidden='true'
        />
        Your saved evidence will be locked after submission. Identity approval
        and financial eligibility are separate.
      </div>
    </section>
  );
}

// Application receipt and tracking.

function ApplicationTracking({ data }: { data: SubmissionData }) {
  const statusLabel = getVerificationStatusLabel(
    data.status,
    data.snapshotCurrent,
  );

  const reviewRecorded =
    data.status === 'under_review' ||
    data.status === 'more_information_required' ||
    data.reviewedAt !== null;

  const decisionRecorded =
    data.status === 'approved' || data.status === 'rejected';

  const timeline = [
    {
      title: 'Application prepared',
      description: formatDate(data.createdAt),
      complete: true,
    },
    {
      title: 'Application submitted',
      description:
        data.submittedAt !== null
          ? formatDate(data.submittedAt)
          : 'No submission date recorded',
      complete: data.submittedAt !== null,
    },
    {
      title: 'Identity assessment',
      description: reviewRecorded
        ? 'Review activity recorded'
        : 'Awaiting authorized review',
      complete: reviewRecorded,
    },
    {
      title: 'Verification decision',
      description: decisionRecorded
        ? statusLabel
        : data.status === 'withdrawn'
          ? 'Application withdrawn'
          : 'No decision recorded',
      complete: decisionRecorded,
    },
  ];

  return (
    <div className='space-y-5'>
      <section className={`${cardClassName} text-center`}>
        <div className='mx-auto flex size-20 items-center justify-center rounded-full border border-indigo-100 bg-primary-light text-primary'>
          <FileCheck2 size={38} strokeWidth={1.5} aria-hidden='true' />
        </div>

        <h2 className='mt-5 text-[27px] font-semibold tracking-tight'>
          {data.status === 'submitted' ? 'Application submitted' : statusLabel}
        </h2>

        <div className='mt-3 inline-flex items-center gap-2 rounded-full bg-primary-light px-4 py-2 text-xs font-medium text-primary'>
          <Clock3 size={15} aria-hidden='true' />

          {data.status === 'submitted' ? 'Awaiting review' : statusLabel}
        </div>

        <p className='mx-auto mt-4 max-w-md text-xs leading-relaxed text-muted'>
          {data.status === 'submitted'
            ? 'Your application has been recorded and is awaiting an administrator review.'
            : data.status === 'under_review'
              ? 'An administrator is reviewing your identity information and supporting documents.'
              : data.status === 'approved'
                ? 'Your identity verification has been approved. You may now request crypto withdrawals if your wallet is active.'
                : data.status === 'rejected'
                  ? 'Your application was not approved. Review the administrator feedback below.'
                  : 'The current application status is shown above. Financial eligibility requires separate authorization.'}
        </p>

        {data.submittedAt !== null && (
          <p className='mt-4 text-xs text-muted'>
            Submitted {formatDate(data.submittedAt)}
          </p>
        )}
        {data.reviewReason && (
          <div className='mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left'>
            <p className='text-xs font-semibold text-amber-950'>Administrator feedback</p>
            <p className='mt-1 text-xs leading-relaxed text-amber-900'>{data.reviewReason}</p>
          </div>
        )}

        <div className='mt-5 rounded-2xl bg-surface p-3 text-left'>
          <p className='text-[11px] text-muted'>Application reference</p>

          <p className='mt-1 font-mono text-xs [overflow-wrap:anywhere]'>
            {data.applicationId}
          </p>
        </div>

        <Link
          href='/notifications'
          prefetch={false}
          className='mt-5 inline-flex items-center gap-2 text-xs font-semibold text-primary'>
          <Bell size={15} aria-hidden='true' />
          View account notifications
        </Link>
      </section>

      {!data.snapshotCurrent && (
        <p
          role='status'
          className='rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
          Your current personal information differs from the submitted identity
          snapshot. The application requires review or re-verification before
          its approval can be relied upon.
        </p>
      )}

      <section className={cardClassName}>
        <h2 className='text-lg font-semibold'>Application timeline</h2>

        <ol className='mt-5 space-y-5'>
          {timeline.map((item, index) => (
            <li key={item.title} className='relative flex gap-3'>
              {index < timeline.length - 1 && (
                <span
                  aria-hidden='true'
                  className='absolute left-[17px] top-9 h-full w-px bg-border'
                />
              )}

              <div
                className={`relative flex size-9 shrink-0 items-center justify-center rounded-full ${
                  item.complete
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-gray-100 text-gray-400'
                }`}>
                {item.complete ? (
                  <CheckCircle2 size={19} aria-hidden='true' />
                ) : (
                  <Circle size={19} aria-hidden='true' />
                )}
              </div>

              <div className='min-w-0 pt-1'>
                <h3 className='text-sm font-medium'>{item.title}</h3>

                <p className='mt-1 text-xs leading-relaxed text-muted'>
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={`${cardClassName} space-y-4`}>
        <h2 className='text-lg font-semibold'>Submitted information</h2>

        <IdentitySummary data={data} />

        <div className='flex items-start gap-2 rounded-2xl bg-primary-light/60 p-4'>
          <ShieldCheck
            size={20}
            className='shrink-0 text-primary'
            aria-hidden='true'
          />

          <p className='text-xs leading-relaxed text-muted'>
            This application is locked against ordinary draft edits. Submission
            does not activate deposits, withdrawals or investment services.
          </p>
        </div>
      </section>
    </div>
  );
}

export default function ApplicationSubmission({
  data,
}: {
  data: SubmissionData;
}) {
  if (data.status !== 'draft') {
    return <ApplicationTracking data={data} />;
  }

  // Reset acknowledgement whenever the reviewed data changes.
  return (
    <SubmissionForm
      key={`${data.applicationId}:${data.profileRevision}:${data.documentRevision}:${data.snapshotCurrent}`}
      data={data}
    />
  );
}
