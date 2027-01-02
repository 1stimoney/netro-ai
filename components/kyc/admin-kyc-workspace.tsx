'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import type { FunctionReturnType } from 'convex/server';

import {
  CheckCircle2,
  Clock3,
  FileCheck2,
  IdCard,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

type KycDetailData = NonNullable<
  FunctionReturnType<typeof api.kyc.admin.adminDetail>
>;

type KycFilter =
  | 'all'
  | 'submitted'
  | 'under_review'
  | 'more_information_required'
  | 'approved'
  | 'rejected';

type KycReviewAction = 'start_review' | 'approve' | 'reject';

const statusOptions: { label: string; value: KycFilter }[] = [
  { label: 'All applications', value: 'all' },
  { label: 'Submitted', value: 'submitted' },
  { label: 'Under review', value: 'under_review' },
  { label: 'More information required', value: 'more_information_required' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
];

const documentLabels: Record<KycDetailData['documents'][number]['kind'], string> = {
  identity_front: 'Identity document · Front / information page',
  identity_back: 'Identity document · Reverse side',
  proof_of_address: 'Proof of residential address',
  selfie: 'Verification selfie',
};

const cardClass =
  'min-w-0 rounded-[24px] border border-border bg-white/90 p-5 sm:p-6';

function statusLabel(status: string) {
  return status.replaceAll('_', ' ');
}

function statusClass(status: string) {
  if (status === 'approved') return 'bg-emerald-50 text-emerald-800';
  if (status === 'rejected') return 'bg-red-50 text-red-800';
  if (status === 'under_review') return 'bg-indigo-50 text-indigo-800';
  return 'bg-amber-50 text-amber-900';
}

function formatDate(timestamp: number | null) {
  if (timestamp === null) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(timestamp) + ' UTC';
}

function displayGender(value: string | null) {
  if (!value) return 'Not provided';
  return value.replaceAll('_', ' ');
}

function fullAddress(details: KycDetailData['identitySnapshot']['details']) {
  return [
    details.addressLine1,
    details.addressLine2,
    details.city,
    details.region,
    details.postalCode,
    details.country,
  ]
    .filter((value) => value.trim().length > 0)
    .join(', ');
}

function getErrorMessage(error: unknown) {
  return error instanceof ConvexError && typeof error.data === 'string'
    ? error.data
    : 'The review action could not be confirmed. Refresh the application before retrying.';
}

function IdentityField({ label, value }: { label: string; value: string }) {
  return (
    <div className='min-w-0 border-b border-border/70 py-3 last:border-0'>
      <dt className='text-[11px] text-muted'>{label}</dt>
      <dd className='mt-1 break-words text-sm font-medium'>{value || '—'}</dd>
    </div>
  );
}

function EvidenceCard({
  applicationId,
  document,
}: {
  applicationId: Id<'kycApplications'>;
  document: KycDetailData['documents'][number];
}) {
  return (
    <figure className='min-w-0 overflow-hidden rounded-2xl border border-border bg-white'>
      <div className='relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-slate-50'>
        {document.id ? (
          <Image
            src={`/api/admin/kyc/document?applicationId=${encodeURIComponent(applicationId)}&documentId=${encodeURIComponent(document.id)}`}
            alt={documentLabels[document.kind]}
            fill
            unoptimized
            sizes='(max-width: 768px) 100vw, 420px'
            className='object-contain'
          />
        ) : (
          <div className='px-4 text-center text-xs text-muted'>
            <FileCheck2 className='mx-auto mb-2 size-7' aria-hidden='true' />
            Preview unavailable
          </div>
        )}
      </div>
      <figcaption className='space-y-2 p-3'>
        <p className='text-xs font-semibold'>{documentLabels[document.kind]}</p>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <span className='text-[10px] text-muted'>
            {(document.sizeBytes / 1024).toFixed(0)} KB · {formatDate(document.createdAt)}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${document.valid ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
            {document.valid ? 'Integrity passed' : 'Integrity failed'}
          </span>
        </div>
        {document.reason && (
          <p className='text-[11px] leading-relaxed text-red-700'>{document.reason}</p>
        )}
      </figcaption>
    </figure>
  );
}

function KycReviewDetail({ data }: { data: KycDetailData }) {
  const { notify } = useLiquid();
  const confirm = useConfirm();
  const review = useMutation(api.kyc.admin.adminReview);

  const [reason, setReason] = useState('');
  const [pendingAction, setPendingAction] = useState<KycReviewAction | null>(null);
  const [error, setError] = useState('');
  const inFlight = useRef(false);

  const details = data.identitySnapshot.details;
  const name =
    [data.identitySnapshot.firstName, data.identitySnapshot.lastName]
      .filter(Boolean)
      .join(' ') || 'Applicant';

  async function runReview(action: KycReviewAction) {
    if (inFlight.current) return;

    const note = reason.trim();

    if (action === 'reject' && !note) {
      setError('Enter a review reason before rejecting this application.');
      return;
    }

    if (action === 'reject' && note.length > 1000) {
      setError('Review feedback must be 1,000 characters or fewer.');
      return;
    }

    if (action === 'approve' && !data.canApprove) {
      setError('Resolve all KYC checks before approving this application.');
      return;
    }

    const labels: Record<KycReviewAction, string> = {
      start_review: 'Start review',
      approve: 'Approve identity',
      reject: 'Reject application',
    };

    const approved = await confirm({
      title: labels[action] + '?',
      description:
        action === 'approve'
          ? 'The application will be marked approved. The investor will then be eligible to request withdrawals if the wallet checks also pass.'
          : action === 'reject'
            ? 'The application will be marked rejected and the investor will receive your review note.'
            : 'The application will move into the administrator review stage.',
      variant: action === 'reject' ? 'danger' : 'default',
      confirmLabel: labels[action],
      cancelLabel: 'Go back',
      details: [
        { label: 'Applicant', value: name },
        { label: 'Email', value: data.applicant.email },
        { label: 'Current status', value: statusLabel(data.status) },
      ],
    });

    if (!approved) return;

    inFlight.current = true;
    setPendingAction(action);
    setError('');

    try {
      await review({
        applicationId: data.id,
        expectedUpdatedAt: data.updatedAt,
        action,
        ...(note ? { reason: note } : {}),
      });

      setReason('');
      notify({
        type: 'success',
        title:
          action === 'approve'
            ? 'Identity verification approved'
            : action === 'reject'
              ? 'Application rejected'
              : 'Application moved to review',
        message: 'The application status, review history and investor notification have been updated.',
      });
    } catch (reviewError) {
      const message = getErrorMessage(reviewError);
      setError(message);
      notify({
        type: 'error',
        title: 'Unable to update KYC application',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPendingAction(null);
    }
  }

  return (
    <div className='space-y-5'>
      <section className={cardClass}>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div className='min-w-0'>
            <p className='text-xs font-medium text-primary'>Application review</p>
            <h2 className='mt-1 break-words text-xl font-semibold tracking-tight'>
              {name}
            </h2>
            <p className='mt-1 break-all text-xs text-muted'>{data.applicant.email}</p>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-[10px] font-semibold capitalize ${statusClass(data.status)}`}>
            {statusLabel(data.status)}
          </span>
        </div>

        <dl className='mt-5 grid gap-x-6 sm:grid-cols-2'>
          <IdentityField label='Date of birth' value={details.dateOfBirth} />
          <IdentityField label='Gender' value={displayGender(details.gender)} />
          <IdentityField label='Country of residence' value={details.country} />
          <IdentityField label='Document type' value={data.documentType?.replaceAll('_', ' ') ?? 'Not selected'} />
          <IdentityField label='Issuing country' value={data.issuingCountry ?? 'Not provided'} />
          <IdentityField label='Email verified' value={data.applicant.emailVerified ? 'Yes' : 'No'} />
          <IdentityField label='Account status' value={data.applicant.accountStatus} />
          <IdentityField label='Submitted' value={formatDate(data.submittedAt)} />
          <div className='sm:col-span-2'>
            <IdentityField label='Residential address' value={fullAddress(details)} />
          </div>
        </dl>

        <div className='mt-4 rounded-2xl bg-slate-50 p-3'>
          <p className='text-[10px] text-muted'>Application reference</p>
          <p className='mt-1 break-all font-mono text-[11px]'>{data.id}</p>
        </div>
      </section>

      <section className={cardClass}>
        <div className='flex items-center gap-2'>
          <ShieldCheck size={18} className='text-primary' aria-hidden='true' />
          <h3 className='text-sm font-semibold'>Approval checks</h3>
        </div>
        <div className='mt-4 space-y-3'>
          {[
            {
              label: 'Current profile matches submitted identity snapshot',
              passed: data.snapshotCurrent,
            },
            {
              label: 'Preliminary KYC eligibility requirements',
              passed: data.eligibility.eligible,
            },
            {
              label: 'All required files pass storage integrity checks',
              passed: data.evidenceComplete,
            },
            {
              label: 'Applicant account is active',
              passed: data.applicant.accountStatus === 'active',
            },
          ].map((item) => (
            <div key={item.label} className='flex items-start gap-2 text-xs'>
              {item.passed ? (
                <CheckCircle2 size={16} className='mt-0.5 shrink-0 text-emerald-600' />
              ) : (
                <XCircle size={16} className='mt-0.5 shrink-0 text-red-600' />
              )}
              <span>{item.label}</span>
            </div>
          ))}
        </div>
        {data.blockers.length > 0 && (
          <ul className='mt-4 list-disc space-y-1 pl-5 text-[11px] leading-relaxed text-amber-900'>
            {data.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}
          </ul>
        )}
      </section>

      <section className={cardClass}>
        <div className='flex items-center gap-2'>
          <IdCard size={18} className='text-primary' aria-hidden='true' />
          <h3 className='text-sm font-semibold'>Submitted identity evidence</h3>
        </div>
        {data.documents.length === 0 ? (
          <p className='mt-4 text-xs text-muted'>No evidence files are attached.</p>
        ) : (
          <div className='mt-4 grid gap-4 sm:grid-cols-2'>
            {data.documents.map((document) => (
              <EvidenceCard
                key={document.id}
                applicationId={data.id}
                document={document}
              />
            ))}
          </div>
        )}
      </section>

      {data.reviewReason && (
        <section className='rounded-[24px] border border-amber-200 bg-amber-50 p-5'>
          <p className='text-xs font-semibold text-amber-950'>Previous administrator feedback</p>
          <p className='mt-2 text-xs leading-relaxed text-amber-900'>{data.reviewReason}</p>
        </section>
      )}

      <section className={cardClass}>
        <h3 className='text-sm font-semibold'>Review decision</h3>
        {data.status === 'submitted' && (
          <p className='mt-2 text-xs leading-relaxed text-muted'>
            Start the review to record that an administrator has taken ownership of this application.
          </p>
        )}
        {data.status === 'under_review' && (
          <>
            <label className='mt-4 block'>
              <span className='mb-2 block text-xs font-medium'>Rejection reason (required to reject)</span>
              <textarea
                rows={3}
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder='Explain why the application does not meet the verification requirements.'
                className='w-full resize-y rounded-2xl border border-border bg-white px-4 py-3 text-xs leading-relaxed outline-none focus:border-primary'
              />
              <span className='mt-1 block text-right text-[10px] text-muted'>{reason.length}/1000</span>
            </label>
          </>
        )}

        {error && (
          <p role='alert' className='mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700'>
            {error}
          </p>
        )}

        {data.status === 'submitted' && (
          <LiquidButton
            loading={pendingAction === 'start_review'}
            disabled={pendingAction !== null}
            onClick={() => void runReview('start_review')}
            className='mt-4 w-full'>
            <Clock3 size={16} />
            Start review
          </LiquidButton>
        )}

        {data.status === 'under_review' && (
          <div className='mt-4 grid gap-2 sm:grid-cols-2'>
            <LiquidButton
              loading={pendingAction === 'approve'}
              disabled={pendingAction !== null || !data.canApprove}
              onClick={() => void runReview('approve')}
              className='w-full'>
              <CheckCircle2 size={16} />
              Approve identity
            </LiquidButton>
            <LiquidButton
              variant='danger'
              loading={pendingAction === 'reject'}
              disabled={pendingAction !== null || !reason.trim()}
              onClick={() => void runReview('reject')}
              className='w-full'>
              <XCircle size={16} />
              Reject application
            </LiquidButton>
          </div>
        )}

        {(data.status === 'approved' || data.status === 'rejected') && (
          <p className='mt-3 text-xs leading-relaxed text-muted'>
            This application has a final decision. Its review history is retained below.
          </p>
        )}
      </section>

      <section className={cardClass}>
        <h3 className='text-sm font-semibold'>Review history</h3>
        {data.history.length === 0 ? (
          <p className='mt-3 text-xs text-muted'>No review events recorded.</p>
        ) : (
          <ol className='mt-4 space-y-4'>
            {data.history.map((event) => (
              <li key={event.id} className='flex items-start gap-3'>
                <span className='mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary'>
                  <Clock3 size={15} />
                </span>
                <div className='min-w-0 flex-1'>
                  <p className='text-xs font-semibold'>
                    {event.event.replaceAll('_', ' ')}
                    {event.fromStatus && event.toStatus
                      ? ` · ${statusLabel(event.fromStatus)} → ${statusLabel(event.toStatus)}`
                      : ''}
                  </p>
                  <p className='mt-1 text-[11px] text-muted'>
                    {event.actor?.name ?? 'Account'} · {formatDate(event.createdAt)}
                  </p>
                  {event.reasonCode && (
                    <p className='mt-1 break-words text-[10px] text-muted'>
                      {event.reasonCode.replaceAll('_', ' ')}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export default function AdminKycWorkspace() {
  const [filter, setFilter] = useState<KycFilter>('all');
  const [selectedId, setSelectedId] = useState<Id<'kycApplications'> | null>(null);

  const result = useQuery(api.kyc.admin.adminList, { status: filter });

  const selectedApplication =
    result?.applications.find((application) => application.id === selectedId) ??
    result?.applications[0] ??
    null;

  const detail = useQuery(
    api.kyc.admin.adminDetail,
    selectedApplication ? { applicationId: selectedApplication.id } : 'skip',
  );

  if (result === undefined) {
    return (
      <section className='mx-auto max-w-[1240px] space-y-5'>
        <LiquidSkeleton className='h-14 w-80 max-w-full' />
        <LiquidSkeleton className='h-80 rounded-[28px]' />
      </section>
    );
  }

  if (result === null) {
    return (
      <section className={cardClass}>
        <p className='text-sm font-semibold'>Administrator access required</p>
        <p className='mt-2 text-xs text-muted'>
          Identity documents and personal information are available only to authenticated administrators.
        </p>
      </section>
    );
  }

  return (
    <section className='netro-reveal mx-auto w-full max-w-[1240px] space-y-6 pb-12'>
      <header>
        <div className='flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <UserRound size={27} strokeWidth={1.6} aria-hidden='true' />
        </div>
        <p className='mt-5 text-xs font-medium text-primary'>Admin operations</p>
        <h1 className='mt-2 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
          Identity verification.
        </h1>
        <p className='mt-3 max-w-2xl text-sm leading-relaxed text-muted'>
          Review submitted identity information, inspect evidence files and record an auditable approval or rejection.
        </p>
      </header>

      <div className='rounded-[24px] border border-amber-200 bg-amber-50 p-4'>
        <p className='text-xs font-semibold text-amber-950'>Development KYC review</p>
        <p className='mt-1 text-[11px] leading-relaxed text-amber-900'>
          This workspace is for testing with synthetic development data. An administrator decision updates the sandbox KYC status; it is not a regulated identity verification or production compliance approval.
        </p>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-3'>
        <label className='flex items-center gap-2 text-xs font-medium'>
          Application status
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as KycFilter)}
            className='h-10 max-w-[230px] rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'>
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <p className='text-[11px] text-muted'>
          {result.applications.length} application{result.applications.length === 1 ? '' : 's'} · Refreshed {formatDate(result.checkedAt)}
        </p>
      </div>

      <div className='grid min-w-0 gap-5 lg:grid-cols-[minmax(280px,0.78fr)_minmax(0,1.6fr)] lg:items-start'>
        <aside className='space-y-3'>
          <h2 className='text-sm font-semibold'>Application queue</h2>
          {result.applications.length === 0 ? (
            <div className={cardClass}>
              <FileCheck2 className='mx-auto size-8 text-muted' aria-hidden='true' />
              <p className='mt-3 text-center text-sm font-semibold'>No applications found</p>
              <p className='mt-1 text-center text-xs leading-relaxed text-muted'>
                Submitted investor applications will appear here.
              </p>
            </div>
          ) : (
            result.applications.map((application) => {
              const applicantName =
                [application.applicant?.firstName, application.applicant?.lastName]
                  .filter(Boolean)
                  .join(' ') || 'Applicant';
              const active = selectedApplication?.id === application.id;

              return (
                <button
                  key={application.id}
                  type='button'
                  onClick={() => setSelectedId(application.id)}
                  aria-pressed={active}
                  className={`w-full rounded-[20px] border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? 'border-primary bg-primary-light/50' : 'border-border bg-white hover:bg-surface'}`}>
                  <div className='flex items-start justify-between gap-2'>
                    <p className='min-w-0 break-words text-sm font-semibold'>{applicantName}</p>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold capitalize ${statusClass(application.status)}`}>
                      {statusLabel(application.status)}
                    </span>
                  </div>
                  <p className='mt-1 break-all text-[11px] text-muted'>
                    {application.applicant?.email ?? 'Account unavailable'}
                  </p>
                  <p className='mt-3 text-[10px] text-muted'>
                    Submitted {formatDate(application.submittedAt)}
                  </p>
                </button>
              );
            })
          )}
        </aside>

        <div className='min-w-0'>
          {!selectedApplication ? (
            <div className={cardClass}>
              <p className='text-sm font-semibold'>Select an application</p>
              <p className='mt-2 text-xs text-muted'>Choose an applicant from the queue to inspect their details.</p>
            </div>
          ) : detail === undefined ? (
            <div className='space-y-4'>
              <LiquidSkeleton className='h-72 rounded-[24px]' />
              <LiquidSkeleton className='h-72 rounded-[24px]' />
            </div>
          ) : detail === null ? (
            <div className={cardClass}>
              <p className='text-sm font-semibold'>Application details unavailable</p>
              <p className='mt-2 text-xs text-muted'>Refresh the queue and select the application again.</p>
            </div>
          ) : (
            <KycReviewDetail key={detail.id} data={detail} />
          )}
        </div>
      </div>
    </section>
  );
}
