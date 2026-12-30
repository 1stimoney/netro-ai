'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';

import { ScanFace, ArrowUpRight } from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidSkeleton } from '@/components/liquid/liquid-loading';

const statusLabels: Record<string, string> = {
  not_started: 'Not started',
  draft: 'Draft prepared',
  submitted: 'Submitted',
  under_review: 'Under review',
  more_information_required: 'More information required',
  approved: 'Approval recorded',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export function getVerificationStatusLabel(
  status: string,
  snapshotCurrent: boolean | null,
) {
  if (snapshotCurrent === false) {
    if (status === 'draft') {
      return 'Draft needs updating';
    }

    if (status === 'approved') {
      return 'Re-verification required';
    }

    return 'Identity information changed';
  }

  return statusLabels[status] ?? 'Status unavailable';
}

export default function VerificationStatus() {
  const verification = useQuery(api.kyc.applications.current, {});

  if (verification === undefined) {
    return <LiquidSkeleton className='h-40 rounded-[24px]' />;
  }

  const status = verification
    ? getVerificationStatusLabel(
        verification.status,
        verification.snapshotCurrent,
      )
    : 'Unavailable';

  return (
    <section
      aria-labelledby='kyc-heading'
      className='netro-reveal rounded-[24px] border border-indigo-100 bg-primary-light/70 p-5'>
      <div className='flex items-start gap-3'>
        <div className='flex size-12 shrink-0 items-center justify-center rounded-[17px] bg-white/80 text-primary'>
          <ScanFace size={25} strokeWidth={1.6} aria-hidden='true' />
        </div>

        <div className='min-w-0 flex-1'>
          <h2 id='kyc-heading' className='text-sm font-semibold'>
            Identity verification
          </h2>

          <p className='mt-2 text-xs leading-[1.75] text-muted'>
            Prepare your identity information for the Netro AI verification
            process.
          </p>

          <p className='mt-3 text-xs font-semibold text-primary'>{status}</p>

          {verification && !verification.eligibility.enabled && (
            <p className='mt-2 text-xs text-muted'>
              Verification preparation is currently disabled.
            </p>
          )}

          <Link
            href='/profile/verification'
            prefetch={false}
            className='mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary-hover'>
            Verification workspace
            <ArrowUpRight size={15} aria-hidden='true' />
          </Link>
        </div>
      </div>
    </section>
  );
}
