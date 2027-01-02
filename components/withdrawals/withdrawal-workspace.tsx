'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';

import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpRight,
  Bitcoin,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { formatWalletAmount } from '@/lib/wallet/format';
import { parseAtomic, parseDisplayAmount } from '@/convex/wallet/amounts';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

const cardClass =
  'glass-card min-w-0 rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

type CryptoAsset = 'USDT' | 'BTC';

function getErrorMessage(error: unknown) {
  return error instanceof ConvexError && typeof error.data === 'string'
    ? error.data
    : 'The withdrawal request could not be confirmed. Refresh your history before retrying.';
}

function statusLabel(status: string) {
  return status.replaceAll('_', ' ');
}

function requestKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

type WithdrawalHistoryItem = {
  id: Id<'withdrawalRequests'>;
  amountAtomic: string;
  cryptoAsset: 'USDT' | 'BTC';
  network: 'TRC20' | 'BITCOIN';
  destinationAddress: string;
  status: string;
  payoutAmountAtomic: string | null;
  payoutDecimals: number | null;
  exchangeRateUsdAtomic: string | null;
  exchangeRateDecimals: number | null;
  transactionHash: string | null;
  adminReason: string | null;
  createdAt: number;
  updatedAt: number;
};

function WithdrawalHistory({
  requests,
  onCancel,
  cancellingId,
}: {
  requests: WithdrawalHistoryItem[];
  onCancel: (id: Id<'withdrawalRequests'>, updatedAt: number) => void;
  cancellingId: string | null;
}) {
  if (requests.length === 0) {
    return (
      <div className='rounded-2xl border border-dashed border-border p-6 text-center'>
        <Clock3 className='mx-auto size-8 text-muted' aria-hidden='true' />
        <p className='mt-3 text-sm font-semibold'>No withdrawal requests yet</p>
        <p className='mt-1 text-xs text-muted'>
          Your submitted crypto withdrawal requests will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className='space-y-3'>
      {requests.map((request) => (
        <article
          key={request.id}
          className='rounded-2xl border border-border p-4 sm:p-5'>
          <div className='flex flex-wrap items-start justify-between gap-3'>
            <div>
              <p className='text-sm font-semibold'>
                {request.cryptoAsset} · {request.network}
              </p>
              <p className='mt-1 text-xs text-muted'>
                Requested {new Intl.DateTimeFormat('en-GB', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: 'UTC',
                }).format(request.createdAt)}
              </p>
            </div>
            <span className='rounded-full bg-primary-light px-3 py-1 text-[10px] font-semibold capitalize text-primary'>
              {statusLabel(request.status)}
            </span>
          </div>

          <div className='mt-4 grid gap-3 sm:grid-cols-2'>
            <div>
              <p className='text-[11px] text-muted'>USD amount</p>
              <p className='mt-1 text-lg font-semibold tabular-nums'>
                ${formatWalletAmount(request.amountAtomic, 2)}
              </p>
            </div>
            {request.payoutAmountAtomic && request.payoutDecimals !== null && (
              <div>
                <p className='text-[11px] text-muted'>Crypto paid</p>
                <p className='mt-1 text-lg font-semibold tabular-nums'>
                  {formatWalletAmount(
                    request.payoutAmountAtomic,
                    request.payoutDecimals,
                  )}{' '}
                  {request.cryptoAsset}
                </p>
              </div>
            )}
            {request.exchangeRateUsdAtomic &&
              request.exchangeRateDecimals !== null && (
                <div className='sm:col-span-2'>
                  <p className='text-[11px] text-muted'>Recorded exchange rate</p>
                  <p className='mt-1 text-sm font-medium tabular-nums'>
                    ${formatWalletAmount(
                      request.exchangeRateUsdAtomic,
                      request.exchangeRateDecimals,
                    )} per 1 {request.cryptoAsset}
                  </p>
                </div>
              )}
          </div>

          <div className='mt-4'>
            <p className='text-[11px] text-muted'>Destination address</p>
            <p className='mt-1 break-all font-mono text-[11px] leading-relaxed'>
              {request.destinationAddress}
            </p>
          </div>

          {request.transactionHash && (
            <div className='mt-3'>
              <p className='text-[11px] text-muted'>Blockchain transaction</p>
              <p className='mt-1 break-all font-mono text-[11px]'>
                {request.transactionHash}
              </p>
            </div>
          )}

          {request.adminReason && (
            <p className='mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900'>
              {request.adminReason}
            </p>
          )}

          {request.status === 'pending' && (
            <LiquidButton
              variant='secondary'
              loading={cancellingId === request.id}
              loadingLabel='Cancelling...'
              disabled={cancellingId !== null}
              onClick={() => onCancel(request.id, request.updatedAt)}
              className='mt-4'>
              Cancel request
            </LiquidButton>
          )}
        </article>
      ))}
    </div>
  );
}

export default function WithdrawalWorkspace() {
  const { notify } = useLiquid();
  const confirm = useConfirm();

  const wallet = useQuery(api.wallet.usd.current, {});
  const kyc = useQuery(api.kyc.applications.current, {});
  const history = useQuery(api.withdrawals.requests.current, {});
  const withdrawalConfig = useQuery(
    api.withdrawals.requests.configuration,
    {},
  );

  const createRequest = useMutation(api.withdrawals.requests.create);
  const cancelRequest = useMutation(api.withdrawals.requests.cancel);

  const [amount, setAmount] = useState('');
  const [cryptoAsset, setCryptoAsset] = useState<CryptoAsset>('USDT');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [pending, setPending] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const inFlight = useRef(false);

  const availableAtomic = wallet?.balances?.availableAtomic ?? '0';
  const availableLabel = formatWalletAmount(availableAtomic, 2);
  const minimumAtomic = withdrawalConfig?.minimumAmountAtomic ?? '0';
  const maximumAtomic = withdrawalConfig?.maximumAmountAtomic ?? '0';

  let amountAtomic: string | null = null;
  try {
    if (amount.trim()) {
      amountAtomic = parseDisplayAmount(amount, 2);
    }
  } catch {
    amountAtomic = null;
  }

  const amountValid =
    amountAtomic !== null &&
    withdrawalConfig !== null &&
    withdrawalConfig !== undefined &&
    parseAtomic(amountAtomic) >= parseAtomic(minimumAtomic) &&
    parseAtomic(amountAtomic) <= parseAtomic(maximumAtomic) &&
    parseAtomic(amountAtomic) <= parseAtomic(availableAtomic);

  const kycApproved =
    kyc?.status === 'approved' &&
    kyc.snapshotCurrent === true &&
    kyc.eligibility.eligible === true;

  const walletReady = wallet?.status === 'ready';
  const canRequest =
    walletReady &&
    kycApproved &&
    wallet?.walletStatus === 'active' &&
    withdrawalConfig !== null &&
    withdrawalConfig !== undefined;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (inFlight.current || !canRequest) return;

    if (!amountValid) {
      setError(
        amountAtomic !== null &&
          parseAtomic(amountAtomic) > parseAtomic(availableAtomic)
          ? 'Withdrawal amount cannot exceed your available USD balance.'
          : amountAtomic !== null &&
              parseAtomic(amountAtomic) < parseAtomic(minimumAtomic)
            ? `The minimum withdrawal amount is ${formatWalletAmount(minimumAtomic, 2)}.`
            : 'Enter a valid withdrawal amount within the available balance and withdrawal limits.',
      );
      return;
    }

    inFlight.current = true;
    setPending(true);
    setError('');

    try {
      const approved = await confirm({
        title: 'Submit crypto withdrawal?',
        description:
          'Your USD amount will be reserved immediately. An administrator will review the request and arrange the crypto transfer.',
        variant: 'default',
        confirmLabel: 'Submit request',
        cancelLabel: 'Go back',
        details: [
          { label: 'USD amount', value: `$${amount || '0.00'}` },
          {
            label: 'Payout asset',
            value: cryptoAsset === 'USDT' ? 'USDT · TRC20' : 'BTC · Bitcoin',
          },
          { label: 'Network transfer', value: 'Admin processed' },
        ],
      });

      if (!approved) return;

      const result = await createRequest({
        requestKey: requestKey(),
        amount,
        cryptoAsset,
        network: cryptoAsset === 'USDT' ? 'TRC20' : 'BITCOIN',
        destinationAddress,
      });

      setAmount('');
      setDestinationAddress('');

      notify({
        type: 'success',
        title: result.duplicate ? 'Request already received' : 'Withdrawal request submitted',
        message:
          'Your USD balance is reserved while the administrator reviews your request.',
      });
    } catch (submitError) {
      const message = getErrorMessage(submitError);
      setError(message);

      notify({
        type: 'error',
        title: 'Unable to submit withdrawal',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  async function handleCancel(
    withdrawalId: Id<'withdrawalRequests'>,
    expectedUpdatedAt: number,
  ) {
    if (inFlight.current) return;

    const approved = await confirm({
      title: 'Cancel withdrawal request?',
      description:
        'This is available only before an administrator starts reviewing the request. The reserved USD balance will be returned to your available balance.',
      variant: 'danger',
      confirmLabel: 'Cancel request',
      cancelLabel: 'Keep request',
    });

    if (!approved) return;

    inFlight.current = true;
    setCancellingId(withdrawalId);

    try {
      await cancelRequest({ withdrawalId, expectedUpdatedAt });
      notify({
        type: 'success',
        title: 'Request cancelled',
        message: 'The reserved USD balance has been released.',
      });
    } catch (cancelError) {
      const message = getErrorMessage(cancelError);
      notify({
        type: 'error',
        title: 'Unable to cancel request',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setCancellingId(null);
    }
  }

  if (
    wallet === undefined ||
    kyc === undefined ||
    history === undefined ||
    withdrawalConfig === undefined
  ) {
    return (
      <section className='mx-auto max-w-[1120px] space-y-6'>
        <LiquidSkeleton className='h-16 w-72 max-w-full' />
        <LiquidSkeleton className='h-[420px] rounded-[28px]' />
        <LiquidSkeleton className='h-64 rounded-[28px]' />
      </section>
    );
  }

  if (wallet === null || history === null || withdrawalConfig === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Withdrawal information is unavailable for this session.
      </p>
    );
  }

  return (
    <section className='netro-reveal mx-auto w-full max-w-[1120px] space-y-7 pb-10'>
      <header>
        <Link
          href='/wallet'
          prefetch={false}
          className='inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-primary'>
          <ArrowLeft size={16} aria-hidden='true' />
          Back to wallet
        </Link>
        <div className='mt-6 flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <ArrowDownToLine size={28} strokeWidth={1.6} aria-hidden='true' />
        </div>
        <p className='mt-5 text-xs font-medium text-primary'>Wallet services</p>
        <h1 className='mt-2 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
          Crypto withdrawals.
        </h1>
        <p className='mt-3 max-w-xl text-sm leading-relaxed text-muted'>
          Request payment to a USDT TRC20 or Bitcoin wallet. Every request is reviewed and processed by the Netro AI admin team.
        </p>
        <Link href='/activity' prefetch={false} className='mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover'>
          View complete activity history <ArrowUpRight size={13} aria-hidden='true' />
        </Link>
      </header>

      <div className='grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start'>
        <div className='space-y-5'>
          <section className={cardClass}>
            <div className='flex items-center justify-between gap-3'>
              <div>
                <p className='text-xs text-muted'>Available USD balance</p>
                <p className='mt-1 text-3xl font-semibold tracking-tight tabular-nums'>
                  ${availableLabel}
                </p>
              </div>
              <div className='flex size-12 items-center justify-center rounded-full bg-primary-light text-primary'>
                <Wallet size={23} aria-hidden='true' />
              </div>
            </div>
            <p className='mt-3 text-[11px] leading-relaxed text-muted'>
              Your balance remains denominated in USD. The admin records the crypto amount and exchange rate when the transfer is completed.
            </p>
          </section>

          {!kycApproved && (
            <section className='rounded-[24px] border border-amber-200 bg-amber-50 p-5'>
              <div className='flex items-start gap-3'>
                <ShieldCheck className='mt-0.5 size-5 shrink-0 text-amber-800' />
                <div>
                  <p className='text-sm font-semibold text-amber-950'>
                    Approved identity verification required
                  </p>
                  <p className='mt-1 text-xs leading-relaxed text-amber-900'>
                    Your latest KYC application must be approved and match your current profile before withdrawals can be requested.
                  </p>
                  <Link
                    href='/profile/verification'
                    className='mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-950 underline underline-offset-4'>
                    Review identity verification <ArrowUpRight size={13} />
                  </Link>
                </div>
              </div>
            </section>
          )}

          {!walletReady && (
            <section className='rounded-[24px] border border-amber-200 bg-amber-50 p-5 text-xs leading-relaxed text-amber-900'>
              Prepare your USD wallet before submitting a withdrawal request.
              <Link href='/wallet' className='ml-1 font-semibold underline underline-offset-4'>
                Open wallet
              </Link>
            </section>
          )}

          <section className={cardClass}>
            <h2 className='text-lg font-semibold'>New withdrawal request</h2>
            <p className='mt-1 text-xs leading-relaxed text-muted'>
              Enter the amount in USD and the wallet address that should receive the crypto.
            </p>

            <form onSubmit={handleSubmit} className='mt-6 space-y-4'>
              <label className='block'>
                <span className='mb-2 block text-xs font-medium'>Withdrawal amount (USD)</span>
                <div className='flex items-center rounded-2xl border border-border bg-white px-4 focus-within:border-primary'>
                  <span className='text-sm text-muted'>$</span>
                  <input
                    required
                    inputMode='decimal'
                    autoComplete='off'
                    value={amount}
                    maxLength={11}
                    aria-describedby='withdrawal-amount-help'
                    onChange={(event) => {
                      const next = event.target.value;

                      if (!/^\d{0,8}(?:\.\d{0,2})?$/.test(next)) {
                        return;
                      }

                      if (next && !next.endsWith('.')) {
                        try {
                          const nextAtomic = parseDisplayAmount(next, 2);

                          if (
                            parseAtomic(nextAtomic) > parseAtomic(availableAtomic)
                          ) {
                            setError('Withdrawal amount cannot exceed your available USD balance.');
                            return;
                          }

                          if (
                            parseAtomic(nextAtomic) >
                            parseAtomic(maximumAtomic)
                          ) {
                            setError(
                              `The maximum withdrawal amount is ${formatWalletAmount(maximumAtomic, 2)}.`,
                            );
                            return;
                          }
                        } catch {
                          return;
                        }
                      }

                      setAmount(next);
                      setError('');
                    }}
                    placeholder='0.00'
                    className='h-12 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none'
                  />
                </div>
                <p id='withdrawal-amount-help' className='mt-2 text-[11px] leading-relaxed text-muted'>
                  Minimum: ${formatWalletAmount(minimumAtomic, 2)} · Maximum: ${formatWalletAmount(maximumAtomic, 2)} · Available: ${availableLabel}
                </p>
              </label>

              <fieldset>
                <legend className='mb-2 text-xs font-medium'>Payout cryptocurrency</legend>
                <div className='grid grid-cols-2 gap-3'>
                  <button
                    type='button'
                    onClick={() => setCryptoAsset('USDT')}
                    aria-pressed={cryptoAsset === 'USDT'}
                    className={`rounded-2xl border p-4 text-left transition-colors ${cryptoAsset === 'USDT' ? 'border-primary bg-primary-light/60' : 'border-border bg-white'}`}>
                    <span className='flex items-center gap-2 text-sm font-semibold'>
                      <span className='flex size-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-700'>₮</span>
                      USDT
                    </span>
                    <span className='mt-2 block text-[11px] text-muted'>TRC20 · TRON</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => setCryptoAsset('BTC')}
                    aria-pressed={cryptoAsset === 'BTC'}
                    className={`rounded-2xl border p-4 text-left transition-colors ${cryptoAsset === 'BTC' ? 'border-primary bg-primary-light/60' : 'border-border bg-white'}`}>
                    <span className='flex items-center gap-2 text-sm font-semibold'>
                      <Bitcoin size={18} aria-hidden='true' />
                      Bitcoin
                    </span>
                    <span className='mt-2 block text-[11px] text-muted'>BTC · Bitcoin mainnet</span>
                  </button>
                </div>
              </fieldset>

              <label className='block'>
                <span className='mb-2 block text-xs font-medium'>
                  {cryptoAsset === 'USDT' ? 'USDT TRC20 wallet address' : 'Bitcoin wallet address'}
                </span>
                <textarea
                  required
                  rows={3}
                  value={destinationAddress}
                  onChange={(event) => setDestinationAddress(event.target.value)}
                  placeholder={cryptoAsset === 'USDT' ? 'Enter your TRON address (starts with T)' : 'Enter your Bitcoin mainnet address'}
                  autoComplete='off'
                  spellCheck={false}
                  className='w-full resize-y rounded-2xl border border-border bg-white px-4 py-3 font-mono text-xs leading-relaxed outline-none focus:border-primary'
                />
              </label>

              <div className='rounded-2xl bg-slate-50 p-4 text-[11px] leading-relaxed text-muted'>
                Check the network and address carefully. Crypto transfers are irreversible. The app validates address format and checksum but cannot prove wallet ownership.
              </div>

              {error && (
                <p role='alert' className='rounded-2xl border border-red-100 bg-red-50 p-3 text-xs text-red-700'>
                  {error}
                </p>
              )}

              <LiquidButton
                type='submit'
                loading={pending}
                loadingLabel='Submitting request...'
                disabled={
                  pending ||
                  !canRequest ||
                  !amountValid ||
                  !destinationAddress.trim()
                }
                className='w-full'>
                Submit withdrawal request
                <ArrowUpRight size={17} aria-hidden='true' />
              </LiquidButton>

              <p className='text-center text-[10px] leading-relaxed text-muted'>
                Requests are manually reviewed. No automatic crypto transfer or live payout is enabled.
              </p>
            </form>
          </section>
        </div>

        <section className={cardClass}>
          <div className='flex items-center justify-between gap-3'>
            <div>
              <h2 className='text-lg font-semibold'>Withdrawal history</h2>
              <p className='mt-1 text-xs text-muted'>Track review and payment status.</p>
            </div>
            <span className='rounded-full bg-slate-100 px-3 py-1 text-[10px] font-medium text-muted'>
              {history.requests.length} requests
            </span>
          </div>
          <div className='mt-5'>
            <WithdrawalHistory
              requests={history.requests}
              onCancel={handleCancel}
              cancellingId={cancellingId}
            />
          </div>
          <div className='mt-5 flex items-start gap-2 border-t border-border pt-4 text-[11px] leading-relaxed text-muted'>
            <CheckCircle2 size={15} className='mt-0.5 shrink-0 text-primary' />
            Your balance is reserved when the request is created. It is released if the request is cancelled, rejected, or definitively fails.
          </div>
        </section>
      </div>
    </section>
  );
}
