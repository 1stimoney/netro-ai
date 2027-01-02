'use client';

import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { CreditCard, ShieldCheck, Clock3, AlertTriangle } from 'lucide-react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { formatWalletAmount } from '@/lib/wallet/format';
import { LiquidSkeleton } from '@/components/liquid/liquid-loading';
import { LiquidEmpty } from '@/components/liquid/liquid-empty';

function formatUsd(value: string) {
  return '$' + formatWalletAmount(value, 2);
}
function formatDate(value: number) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(value);
}

const statusStyle: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800',
  succeeded: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-red-50 text-red-700',
  expired: 'bg-gray-100 text-gray-600',
  review_required: 'bg-orange-50 text-orange-800',
};

type StatusFilter =
  | 'all'
  | 'pending'
  | 'succeeded'
  | 'failed'
  | 'expired'
  | 'review_required';

export default function AdminDepositsWorkspace() {
  const [status, setStatus] = useState<StatusFilter>('all');
  const [transactionIds, setTransactionIds] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const requestVerification = useMutation(api.payments.flutterwave.adminRequestVerification);
  const data = useQuery(api.payments.flutterwave.adminList, { status });

  if (data === undefined) {
    return (
      <section className='space-y-6'>
        <LiquidSkeleton className='h-10 w-72' />
        <LiquidSkeleton className='h-36 rounded-[26px]' />
        <LiquidSkeleton className='h-72 rounded-[26px]' />
      </section>
    );
  }
  if (data === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Deposit operations are unavailable for this administrator session.
      </p>
    );
  }

  const deposits = data.deposits;
  const pending = deposits.filter((item) => item.status === 'pending').length;
  const credited = deposits.filter((item) => item.ledgerCredited).length;
  const review = deposits.filter((item) => item.status === 'review_required').length;

  return (
    <section className='netro-reveal space-y-6 lg:space-y-8'>
      <header>
        <p className='text-xs font-medium text-primary'>Payment operations</p>
        <h1 className='mt-2 text-[32px] font-semibold tracking-[-0.05em] sm:text-[40px]'>
          Deposit management.
        </h1>
        <p className='mt-2 max-w-2xl text-sm leading-relaxed text-muted'>
          Monitor Flutterwave USD checkout attempts, server verification and simulated ledger credits.
        </p>
      </header>

      <div className='grid gap-3 sm:grid-cols-3'>
        <article className='rounded-[22px] border border-border bg-white p-4'>
          <div className='flex items-center gap-2 text-xs text-muted'>
            <CreditCard size={16} /> Recent deposits
          </div>
          <p className='mt-3 text-2xl font-semibold tabular-nums'>{deposits.length}</p>
        </article>
        <article className='rounded-[22px] border border-border bg-white p-4'>
          <div className='flex items-center gap-2 text-xs text-muted'>
            <Clock3 size={16} /> Awaiting payment
          </div>
          <p className='mt-3 text-2xl font-semibold tabular-nums'>{pending}</p>
        </article>
        <article className='rounded-[22px] border border-border bg-white p-4'>
          <div className='flex items-center gap-2 text-xs text-muted'>
            <AlertTriangle size={16} /> Manual review
          </div>
          <p className='mt-3 text-2xl font-semibold tabular-nums'>{review}</p>
        </article>
      </div>

      <section className='rounded-[26px] border border-border bg-white p-5 sm:p-7'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div>
            <h2 className='text-lg font-semibold'>Flutterwave deposits</h2>
            <p className='mt-1 text-xs text-muted'>
              {credited} of these recent records have a ledger credit.
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <select
              aria-label='Filter deposits by status'
              value={status}
              onChange={(event) => setStatus(event.target.value as StatusFilter)}
              className='rounded-full border border-border bg-white px-3 py-2 text-xs'>
              <option value='all'>All statuses</option>
              <option value='pending'>Pending</option>
              <option value='succeeded'>Succeeded</option>
              <option value='failed'>Failed</option>
              <option value='expired'>Expired</option>
              <option value='review_required'>Needs review</option>
            </select>
            <span className='rounded-full bg-indigo-50 px-3 py-1.5 text-[10px] font-medium text-indigo-700'>
              USD · Sandbox
            </span>
          </div>
        </div>

        {actionMessage && (
          <p role='status' className='mt-4 rounded-xl bg-primary-light p-3 text-xs text-primary'>{actionMessage}</p>
        )}

        {deposits.length === 0 ? (
          <div className='mt-5'>
            <LiquidEmpty
              type='activity'
              size='compact'
              title='No deposits recorded'
              description='Flutterwave payment attempts will appear here.'
            />
          </div>
        ) : (
          <div className='mt-5 space-y-3'>
            {deposits.map((deposit) => (
              <article key={deposit.id} className='rounded-2xl border border-border p-4'>
                <div className='flex flex-wrap items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <p className='text-base font-semibold tabular-nums'>
                      {formatUsd(deposit.amountAtomic)}
                    </p>
                    <p className='mt-1 break-all font-mono text-[10px] text-muted'>
                      {deposit.txRef}
                    </p>
                  </div>
                  <span className={'rounded-full px-2.5 py-1 text-[10px] font-medium ' + (statusStyle[deposit.status] ?? 'bg-gray-100 text-gray-600')}>
                    {deposit.status.replaceAll('_', ' ')}
                  </span>
                </div>

                <div className='mt-4 grid gap-3 text-xs sm:grid-cols-2'>
                  <div>
                    <p className='text-muted'>Investor</p>
                    <p className='mt-1 font-medium'>{deposit.investor?.name ?? 'Unavailable'}</p>
                    <p className='mt-0.5 break-all text-[11px] text-muted'>
                      {deposit.investor?.email ?? '—'}
                    </p>
                  </div>
                  <div>
                    <p className='text-muted'>Created (UTC)</p>
                    <p className='mt-1 font-medium'>{formatDate(deposit.createdAt)}</p>
                  </div>
                  <div>
                    <p className='text-muted'>Flutterwave transaction</p>
                    <p className='mt-1 break-all font-mono text-[11px]'>
                      {deposit.providerTransactionId ?? 'Not verified'}
                    </p>
                  </div>
                  <div>
                    <p className='text-muted'>Ledger credit</p>
                    <p className='mt-1 flex items-center gap-1.5 font-medium'>
                      <ShieldCheck size={14} className={deposit.ledgerCredited ? 'text-emerald-600' : 'text-muted'} />
                      {deposit.ledgerCredited ? 'Credited once' : 'Not credited'}
                    </p>
                  </div>
                </div>

                {deposit.failureReason && (
                  <p className='mt-3 rounded-xl bg-orange-50 p-3 text-xs leading-relaxed text-orange-800'>
                    {deposit.failureReason}
                  </p>
                )}

                {(deposit.status === 'pending' ||
                  deposit.status === 'expired' ||
                  deposit.status === 'review_required') && (
                  <div className='mt-4 flex flex-col gap-2 sm:flex-row'>
                    <input
                      type='text'
                      inputMode='numeric'
                      aria-label={'Flutterwave transaction ID for ' + deposit.txRef}
                      placeholder='Enter Flutterwave transaction ID'
                      value={transactionIds[deposit.id] ?? deposit.providerTransactionId ?? ''}
                      onChange={(event) =>
                        setTransactionIds((current) => ({
                          ...current,
                          [deposit.id]: event.target.value,
                        }))
                      }
                      className='min-w-0 flex-1 rounded-xl border border-border bg-white px-3 py-2 text-xs font-mono'
                    />
                    <button
                      type='button'
                      disabled={
                        busyId === deposit.id ||
                        !/^[0-9]{1,24}$/.test(
                          transactionIds[deposit.id] ?? deposit.providerTransactionId ?? '',
                        )
                      }
                      onClick={() => {
                        const transactionId =
                          transactionIds[deposit.id] ?? deposit.providerTransactionId ?? '';
                        setBusyId(deposit.id);
                        setActionMessage('');
                        void requestVerification({
                          depositId: deposit.id as Id<'flutterwaveDeposits'>,
                          transactionId,
                        })
                          .then(() => setActionMessage('Server-side verification queued for ' + deposit.txRef + '.'))
                          .catch(() => setActionMessage('Verification could not be queued. Check the transaction ID and retry.'))
                          .finally(() => setBusyId(null));
                      }}
                      className='rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50'>
                      {busyId === deposit.id ? 'Queuing…' : 'Reverify with Flutterwave'}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        <p className='mt-5 text-[11px] text-muted'>
          Last refreshed {formatDate(data.checkedAt)}. This panel is monitoring-only; it does not provide manual wallet-credit controls.
        </p>
      </section>
    </section>
  );
}
