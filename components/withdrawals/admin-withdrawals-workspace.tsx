'use client';

import { useState } from 'react';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';

import {
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  ShieldCheck,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';

import { formatWalletAmount } from '@/lib/wallet/format';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

import AdminWithdrawalSettings from './admin-withdrawal-settings';

type WithdrawalStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'processing'
  | 'completed'
  | 'rejected'
  | 'failed'
  | 'cancelled';

type AdminWithdrawal = {
  id: Id<'withdrawalRequests'>;
  currency: 'USD';
  amountAtomic: string;
  cryptoAsset: 'USDT' | 'BTC';
  network: 'TRC20' | 'BITCOIN';
  destinationAddress: string;
  status: WithdrawalStatus;
  payoutAmountAtomic: string | null;
  payoutDecimals: number | null;
  exchangeRateUsdAtomic: string | null;
  exchangeRateDecimals: number | null;
  transactionHash: string | null;
  adminReason: string | null;
  createdAt: number;
  updatedAt: number;
  investor: {
    id: Id<'users'>;
    email: string;
    firstName: string | null;
    lastName: string | null;
  } | null;
};

const cardClass =
  'glass-card min-w-0 rounded-[24px] border border-border bg-white/90 p-5 sm:p-6';

const statusOptions: { label: string; value: 'all' | WithdrawalStatus }[] = [
  { label: 'All requests', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Under review', value: 'under_review' },
  { label: 'Approved', value: 'approved' },
  { label: 'Processing', value: 'processing' },
  { label: 'Completed', value: 'completed' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Failed', value: 'failed' },
  { label: 'Cancelled', value: 'cancelled' },
];

function errorMessage(error: unknown) {
  return error instanceof ConvexError && typeof error.data === 'string'
    ? error.data
    : 'The action could not be confirmed. Refresh the queue before retrying.';
}

function statusLabel(status: string) {
  return status.replaceAll('_', ' ');
}

function AdminWithdrawalCard({
  request,
}: {
  request: AdminWithdrawal;
}) {
  const { notify } = useLiquid();
  const confirm = useConfirm();
  const transition = useMutation(api.withdrawals.requests.adminTransition);

  const [reason, setReason] = useState('');
  const [cryptoAmount, setCryptoAmount] = useState('');
  const [exchangeRateUsd, setExchangeRateUsd] = useState('');
  const [transactionHash, setTransactionHash] = useState('');
  const [confirmedOnChain, setConfirmedOnChain] = useState(false);
  const [confirmedNoTransfer, setConfirmedNoTransfer] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const investorName =
    [request.investor?.firstName, request.investor?.lastName]
      .filter(Boolean)
      .join(' ') || 'Investor';

  async function runAction(
    action:
      | 'start_review'
      | 'approve'
      | 'reject'
      | 'start_processing'
      | 'return_to_review'
      | 'complete'
      | 'fail',
  ) {
    if (pendingAction) return;

    if (
      (action === 'reject' ||
        action === 'return_to_review' ||
        action === 'fail') &&
      !reason.trim()
    ) {
      notify({
        type: 'error',
        title: 'Reason required',
        message: 'Enter an explanation before taking this action.',
      });
      return;
    }

    if (action === 'complete' && !confirmedOnChain) {
      notify({
        type: 'error',
        title: 'On-chain confirmation required',
        message: 'Confirm that the transfer is visible and sufficiently confirmed on the selected blockchain.',
      });
      return;
    }

    if (action === 'fail' && !confirmedNoTransfer) {
      notify({
        type: 'error',
        title: 'Transfer outcome not confirmed',
        message: 'Confirm that no crypto was transferred before releasing the reserved USD balance.',
      });
      return;
    }

    const labels: Record<typeof action, string> = {
      start_review: 'Start review',
      approve: 'Approve withdrawal',
      reject: 'Reject withdrawal',
      start_processing: 'Mark as processing',
      return_to_review: 'Return to review',
      complete: 'Mark completed',
      fail: 'Mark failed',
    };

    const approved = await confirm({
      title: labels[action] + '?',
      description:
        action === 'complete'
          ? 'This records the blockchain transfer and consumes the reserved USD balance. Verify the transaction hash, crypto amount and exchange rate before continuing.'
          : action === 'reject' || action === 'fail'
            ? 'This action releases the reserved USD balance back to the investor.'
            : 'This updates the withdrawal request and records the action in the admin audit history.',
      variant:
        action === 'reject' || action === 'fail' ? 'danger' : 'default',
      confirmLabel: labels[action],
      cancelLabel: 'Cancel',
      details: [
        { label: 'Investor', value: investorName },
        { label: 'Requested', value: `$${formatWalletAmount(request.amountAtomic, 2)} USD` },
        { label: 'Payout', value: `${request.cryptoAsset} · ${request.network}` },
      ],
    });

    if (!approved) return;

    setPendingAction(action);

    try {
      await transition({
        withdrawalId: request.id,
        expectedUpdatedAt: request.updatedAt,
        action,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...(action === 'complete'
          ? {
              cryptoAmount,
              exchangeRateUsd,
              transactionHash,
              confirmedOnChain: true,
            }
          : {}),
        ...(action === 'fail' ? { confirmedNoTransfer: true } : {}),
      });

      notify({
        type: 'success',
        title: 'Withdrawal updated',
        message: `The request is now ${action === 'complete' ? 'completed' : action === 'fail' ? 'failed' : action.replaceAll('_', ' ')}.`,
      });

      setReason('');
      setCryptoAmount('');
      setExchangeRateUsd('');
      setTransactionHash('');
      setConfirmedOnChain(false);
      setConfirmedNoTransfer(false);
    } catch (error) {
      const message = errorMessage(error);
      notify({
        type: 'error',
        title: 'Unable to update withdrawal',
        message,
        durationMs: 7000,
      });
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <article className={cardClass}>
      <div className='flex flex-wrap items-start justify-between gap-3'>
        <div className='min-w-0'>
          <p className='text-sm font-semibold'>{investorName}</p>
          <p className='mt-1 break-all text-xs text-muted'>
            {request.investor?.email ?? 'Investor account unavailable'}
          </p>
        </div>
        <span className='rounded-full bg-primary-light px-3 py-1 text-[10px] font-semibold capitalize text-primary'>
          {statusLabel(request.status)}
        </span>
      </div>

      <div className='mt-5 grid gap-3 sm:grid-cols-3'>
        <div className='rounded-2xl bg-slate-50 p-3'>
          <p className='text-[10px] text-muted'>USD requested</p>
          <p className='mt-1 text-lg font-semibold tabular-nums'>
            ${formatWalletAmount(request.amountAtomic, 2)}
          </p>
        </div>
        <div className='rounded-2xl bg-slate-50 p-3'>
          <p className='text-[10px] text-muted'>Crypto network</p>
          <p className='mt-1 text-sm font-semibold'>
            {request.cryptoAsset} · {request.network}
          </p>
        </div>
        <div className='rounded-2xl bg-slate-50 p-3'>
          <p className='text-[10px] text-muted'>Submitted</p>
          <p className='mt-1 text-sm font-semibold'>
            {new Intl.DateTimeFormat('en-GB', {
              dateStyle: 'medium',
              timeZone: 'UTC',
            }).format(request.createdAt)}
          </p>
        </div>
      </div>

      <div className='mt-4'>
        <p className='text-[11px] font-medium text-muted'>Destination address</p>
        <p className='mt-1 break-all rounded-xl bg-slate-50 p-3 font-mono text-[11px] leading-relaxed'>
          {request.destinationAddress}
        </p>
      </div>

      {request.transactionHash && (
        <div className='mt-3'>
          <p className='text-[11px] font-medium text-muted'>Transaction hash</p>
          <p className='mt-1 break-all font-mono text-[11px]'>
            {request.transactionHash}
          </p>
        </div>
      )}
      {request.payoutAmountAtomic &&
        request.payoutDecimals !== null &&
        request.exchangeRateUsdAtomic &&
        request.exchangeRateDecimals !== null && (
          <div className='mt-3 grid gap-3 sm:grid-cols-2'>
            <div>
              <p className='text-[11px] font-medium text-muted'>Crypto paid</p>
              <p className='mt-1 text-sm font-semibold tabular-nums'>
                {formatWalletAmount(request.payoutAmountAtomic, request.payoutDecimals)} {request.cryptoAsset}
              </p>
            </div>
            <div>
              <p className='text-[11px] font-medium text-muted'>Recorded USD rate</p>
              <p className='mt-1 text-sm font-semibold tabular-nums'>
                ${formatWalletAmount(request.exchangeRateUsdAtomic, request.exchangeRateDecimals)} / {request.cryptoAsset}
              </p>
            </div>
          </div>
        )}

      {request.adminReason && (
        <p className='mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900'>
          Previous admin note: {request.adminReason}
        </p>
      )}

      {request.status === 'processing' && (
        <div className='mt-5 space-y-3 rounded-2xl border border-border p-4'>
          <h3 className='text-sm font-semibold'>Record crypto transfer</h3>
          <p className='text-[11px] leading-relaxed text-muted'>
            Complete this only after the transaction is visible and sufficiently confirmed on the selected network.
          </p>

          <div className='grid gap-3 sm:grid-cols-2'>
            <label className='block'>
              <span className='mb-1.5 block text-[11px] font-medium'>Crypto amount sent</span>
              <input
                value={cryptoAmount}
                onChange={(event) => setCryptoAmount(event.target.value)}
                inputMode='decimal'
                placeholder={request.cryptoAsset === 'USDT' ? 'e.g. 100.000000' : 'e.g. 0.00100000'}
                className='h-11 w-full rounded-xl border border-border px-3 text-xs outline-none focus:border-primary'
              />
            </label>
            <label className='block'>
              <span className='mb-1.5 block text-[11px] font-medium'>USD per 1 {request.cryptoAsset}</span>
              <input
                value={exchangeRateUsd}
                onChange={(event) => setExchangeRateUsd(event.target.value)}
                inputMode='decimal'
                placeholder='e.g. 1.00000000'
                className='h-11 w-full rounded-xl border border-border px-3 text-xs outline-none focus:border-primary'
              />
            </label>
          </div>

          <label className='block'>
            <span className='mb-1.5 block text-[11px] font-medium'>Blockchain transaction hash</span>
            <input
              value={transactionHash}
              onChange={(event) => setTransactionHash(event.target.value)}
              autoComplete='off'
              spellCheck={false}
              placeholder='64-character transaction hash'
              className='h-11 w-full rounded-xl border border-border px-3 font-mono text-xs outline-none focus:border-primary'
            />
          </label>

          <label className='flex items-start gap-2 text-[11px] leading-relaxed'>
            <input
              type='checkbox'
              checked={confirmedOnChain}
              onChange={(event) => setConfirmedOnChain(event.target.checked)}
              className='mt-0.5'
            />
            I verified this transaction on the selected blockchain and confirmed the destination and amount.
          </label>

          <LiquidButton
            loading={pendingAction === 'complete'}
            loadingLabel='Recording transfer...'
            disabled={
              pendingAction !== null ||
              !cryptoAmount.trim() ||
              !exchangeRateUsd.trim() ||
              !transactionHash.trim() ||
              !confirmedOnChain
            }
            onClick={() => void runAction('complete')}
            className='w-full'>
            <CheckCircle2 size={16} />
            Record completed transfer
          </LiquidButton>

          <div className='border-t border-border pt-3'>
            <label className='mb-2 block text-[11px] font-medium'>
              Reason for failure or returning to review
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder='Explain the failure or why the payout needs further review...'
              className='w-full rounded-xl border border-border px-3 py-2 text-xs outline-none focus:border-primary'
            />
            <label className='mt-2 flex items-start gap-2 text-[11px] leading-relaxed'>
              <input
                type='checkbox'
                checked={confirmedNoTransfer}
                onChange={(event) => setConfirmedNoTransfer(event.target.checked)}
                className='mt-0.5'
              />
              I confirm no crypto was transferred and the reserved USD can be released.
            </label>
            <LiquidButton
              variant='danger'
              loading={pendingAction === 'fail'}
              loadingLabel='Recording failure...'
              disabled={
                pendingAction !== null ||
                !reason.trim() ||
                !confirmedNoTransfer
              }
              onClick={() => void runAction('fail')}
              className='mt-3 w-full'>
              Mark transfer failed and release USD
            </LiquidButton>
          </div>

          <LiquidButton
            variant='secondary'
            loading={pendingAction === 'return_to_review'}
            disabled={pendingAction !== null || !reason.trim()}
            onClick={() => void runAction('return_to_review')}
            className='w-full'>
            Return to review
          </LiquidButton>
        </div>
      )}

      {(request.status === 'pending' ||
        request.status === 'under_review' ||
        request.status === 'approved') && (
        <label className='mt-4 block'>
          <span className='mb-1.5 block text-[11px] font-medium'>
            Admin reason (required for rejection)
          </span>
          <textarea
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder='Optional note or rejection reason...'
            className='w-full rounded-xl border border-border px-3 py-2 text-xs outline-none focus:border-primary'
          />
        </label>
      )}

      <div className='mt-5 flex flex-wrap gap-2'>
        {request.status === 'pending' && (
          <>
            <LiquidButton
              loading={pendingAction === 'start_review'}
              disabled={pendingAction !== null}
              onClick={() => void runAction('start_review')}>
              Start review
            </LiquidButton>
            <LiquidButton
              variant='danger'
              loading={pendingAction === 'reject'}
              disabled={pendingAction !== null || !reason.trim()}
              onClick={() => void runAction('reject')}>
              Reject
            </LiquidButton>
          </>
        )}

        {request.status === 'under_review' && (
          <>
            <LiquidButton
              loading={pendingAction === 'approve'}
              disabled={pendingAction !== null}
              onClick={() => void runAction('approve')}>
              Approve
            </LiquidButton>
            <LiquidButton
              variant='danger'
              loading={pendingAction === 'reject'}
              disabled={pendingAction !== null || !reason.trim()}
              onClick={() => void runAction('reject')}>
              Reject
            </LiquidButton>
          </>
        )}

        {request.status === 'approved' && (
          <>
            <LiquidButton
              loading={pendingAction === 'start_processing'}
              disabled={pendingAction !== null}
              onClick={() => void runAction('start_processing')}>
              Mark as processing
              <ArrowUpRight size={15} />
            </LiquidButton>
            <LiquidButton
              variant='danger'
              loading={pendingAction === 'reject'}
              disabled={pendingAction !== null || !reason.trim()}
              onClick={() => void runAction('reject')}>
              Reject
            </LiquidButton>
          </>
        )}
      </div>
    </article>
  );
}

export default function AdminWithdrawalsWorkspace() {
  const [filter, setFilter] = useState<'all' | WithdrawalStatus>('all');

  const result = useQuery(api.withdrawals.requests.adminList, {
    status: filter,
  });

  if (result === undefined) {
    return (
      <section className='mx-auto max-w-[1240px] space-y-5'>
        <LiquidSkeleton className='h-16 w-80 max-w-full' />
        <LiquidSkeleton className='h-72 rounded-[28px]' />
        <LiquidSkeleton className='h-72 rounded-[28px]' />
      </section>
    );
  }

  if (result === null) {
    return (
      <section className={cardClass}>
        <p className='text-sm font-semibold'>Administrator access required</p>
        <p className='mt-2 text-xs text-muted'>
          This queue is available only to authenticated Netro AI administrators.
        </p>
      </section>
    );
  }

  return (
    <section className='netro-reveal mx-auto w-full max-w-[1240px] space-y-6 pb-12'>
      <header className='flex flex-wrap items-end justify-between gap-4'>
        <div>
          <div className='flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
            <ShieldCheck size={28} strokeWidth={1.6} aria-hidden='true' />
          </div>
          <p className='mt-5 text-xs font-medium text-primary'>Admin operations</p>
          <h1 className='mt-2 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
            Crypto withdrawals.
          </h1>
          <p className='mt-3 max-w-2xl text-sm leading-relaxed text-muted'>
            Review investor requests, process manual USDT TRC20 and Bitcoin payouts, and record confirmed blockchain transactions.
          </p>
        </div>
        <div className='rounded-2xl border border-border bg-white px-4 py-3 text-right'>
          <p className='text-[10px] text-muted'>Requests shown</p>
          <p className='mt-1 text-xl font-semibold tabular-nums'>
            {result.requests.length}
          </p>
        </div>
      </header>

      <section className='rounded-[24px] border border-amber-200 bg-amber-50 p-4'>
        <p className='text-xs font-semibold text-amber-950'>Manual payout mode · Sandbox ledger</p>
        <p className='mt-1 text-[11px] leading-relaxed text-amber-900'>
          No wallet is connected and no crypto is sent by this application. Make the transfer using the company treasury, verify it on-chain, then record the amount, rate and transaction hash here.
        </p>
      </section>

      <AdminWithdrawalSettings />

      <div className='flex flex-wrap items-center justify-between gap-3'>
        <label className='flex items-center gap-2 text-xs font-medium'>
          Filter
          <select
            value={filter}
            onChange={(event) =>
              setFilter(event.target.value as 'all' | WithdrawalStatus)
            }
            className='h-10 rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'>
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <p className='text-[11px] text-muted'>
          Queue refreshed {new Intl.DateTimeFormat('en-GB', {
            timeStyle: 'short',
            timeZone: 'UTC',
          }).format(result.checkedAt)} UTC
        </p>
      </div>

      {result.requests.length === 0 ? (
        <div className={cardClass}>
          <Clock3 className='mx-auto size-8 text-muted' aria-hidden='true' />
          <p className='mt-3 text-center text-sm font-semibold'>
            No withdrawal requests in this view
          </p>
        </div>
      ) : (
        <div className='space-y-4'>
          {result.requests.map((request) => (
            <AdminWithdrawalCard
              key={request.id}
              request={request as AdminWithdrawal}
            />
          ))}
        </div>
      )}
    </section>
  );
}
