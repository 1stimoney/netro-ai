'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  CreditCard,
  Info,
  ShieldCheck,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { parseAtomic, parseDisplayAmount } from '@/convex/wallet/amounts';
import { formatWalletAmount } from '@/lib/wallet/format';
import { LiquidButton, LiquidSkeleton } from '@/components/liquid/liquid-loading';
import { LiquidEmpty } from '@/components/liquid/liquid-empty';
import { useLiquid } from '@/components/liquid/liquid-provider';

type CheckoutConfig = NonNullable<
  FunctionReturnType<typeof api.payments.flutterwave.configuration>
>;
type Deposit = NonNullable<
  FunctionReturnType<typeof api.payments.flutterwave.get>
>;

type FlutterwaveCallback = {
  status?: string;
  transaction_id?: string | number;
  tx_ref?: string;
};
type FlutterwaveOptions = {
  public_key: string;
  payload_hash: string;
  tx_ref: string;
  amount: number;
  currency: 'USD';
  payment_options: 'card';
  customer: { email: string; name?: string };
  customizations: { title: string; description: string };
  callback: (response: FlutterwaveCallback) => void;
  onclose?: () => void;
};

declare global {
  interface Window {
    FlutterwaveCheckout?: (options: FlutterwaveOptions) => void;
  }
}

const cardClass =
  'glass-card min-w-0 rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';
const presets = ['25.00', '50.00', '100.00', '250.00'];

const statusLabels: Record<Deposit['status'], string> = {
  pending: 'Awaiting payment',
  succeeded: 'Credited',
  failed: 'Failed',
  expired: 'Expired',
  review_required: 'Needs review',
};
const statusStyles: Record<Deposit['status'], string> = {
  pending: 'bg-amber-50 text-amber-800',
  succeeded: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-red-50 text-red-700',
  expired: 'bg-gray-100 text-gray-600',
  review_required: 'bg-orange-50 text-orange-800',
};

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
function validateAmount(value: string, config: CheckoutConfig) {
  try {
    const atomic = parseDisplayAmount(value, 2);
    const amount = parseAtomic(atomic);
    if (
      amount < parseAtomic(config.minimumAmountAtomic) ||
      amount > parseAtomic(config.maximumAmountAtomic)
    ) return null;
    return atomic;
  } catch {
    return null;
  }
}
function DepositStatus({ status }: { status: Deposit['status'] }) {
  return (
    <span className={'rounded-full px-2.5 py-1 text-[10px] font-medium ' + statusStyles[status]}>
      {statusLabels[status]}
    </span>
  );
}

function DepositHistory({
  records,
  selectedId,
  onSelect,
}: {
  records: Deposit[] | null | undefined;
  selectedId: Id<'flutterwaveDeposits'> | null;
  onSelect: (id: Id<'flutterwaveDeposits'>) => void;
}) {
  return (
    <section className={cardClass}>
      <div className='flex items-center justify-between gap-3'>
        <h2 className='text-lg font-semibold'>Deposit history</h2>
        <span className='text-xs text-muted'>{records?.length ?? 0} records</span>
      </div>
      {records === undefined ? (
        <LiquidSkeleton className='mt-5 h-28 rounded-2xl' />
      ) : !records || records.length === 0 ? (
        <LiquidEmpty
          type='activity'
          size='compact'
          title='No Flutterwave deposits yet'
          description='Your completed and pending deposit attempts will appear here.'
        />
      ) : (
        <div className='mt-5 space-y-2'>
          {records.map((record) => (
            <button
              key={record.id}
              type='button'
              onClick={() => onSelect(record.id)}
              className={
                'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ' +
                (selectedId === record.id
                  ? 'border-primary bg-primary-light/50'
                  : 'border-border hover:bg-surface')
              }>
              <span className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary'>
                <CreditCard size={18} aria-hidden='true' />
              </span>
              <span className='min-w-0 flex-1'>
                <span className='block text-sm font-semibold tabular-nums'>
                  {formatUsd(record.amountAtomic)}
                </span>
                <span className='mt-1 block truncate text-[11px] text-muted'>
                  {formatDate(record.createdAt)}
                </span>
              </span>
              <DepositStatus status={record.status} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function DepositDetails({ deposit }: { deposit: Deposit }) {
  return (
    <section className={cardClass}>
      <div className='flex items-center justify-between gap-3'>
        <h2 className='text-lg font-semibold'>Payment status</h2>
        <DepositStatus status={deposit.status} />
      </div>
      <div className='mt-5 rounded-[22px] bg-surface p-5'>
        {deposit.status === 'succeeded' ? (
          <CheckCircle2 size={26} className='text-emerald-600' aria-hidden='true' />
        ) : (
          <Clock3 size={26} className='text-primary' aria-hidden='true' />
        )}
        <p className='mt-4 text-xs text-muted'>Requested deposit</p>
        <p className='mt-1 text-[32px] font-semibold tracking-tight tabular-nums'>
          {formatUsd(deposit.amountAtomic)}
        </p>
        <p className='mt-2 text-xs leading-relaxed text-muted'>
          {deposit.ledgerCredited
            ? 'Flutterwave verified the USD transaction and the amount was credited to your simulated USD wallet.'
            : deposit.status === 'review_required'
              ? 'Payment was received but could not be credited automatically. The operations team must review it.'
              : deposit.status === 'pending'
                ? 'Waiting for Flutterwave confirmation. A verified webhook or server-side verification will update this status.'
                : 'This payment did not result in a wallet credit.'}
        </p>
      </div>
      <dl className='mt-5 space-y-3 text-xs'>
        <div>
          <dt className='text-muted'>Payment reference</dt>
          <dd className='mt-1 break-all font-medium'>{deposit.txRef}</dd>
        </div>
        {deposit.providerTransactionId && (
          <div>
            <dt className='text-muted'>Flutterwave transaction ID</dt>
            <dd className='mt-1 break-all font-mono'>{deposit.providerTransactionId}</dd>
          </div>
        )}
        {deposit.flwRef && (
          <div>
            <dt className='text-muted'>Flutterwave reference</dt>
            <dd className='mt-1 break-all font-mono'>{deposit.flwRef}</dd>
          </div>
        )}
        {[
          ['Created (UTC)', formatDate(deposit.createdAt)],
          ['Expires (UTC)', formatDate(deposit.expiresAt)],
          ['Payment verified', deposit.paymentVerified ? 'Yes' : 'No'],
          ['Wallet credited', deposit.ledgerCredited ? 'Yes' : 'No'],
        ].map(([label, value]) => (
          <div key={label} className='flex justify-between gap-3'>
            <dt className='text-muted'>{label}</dt>
            <dd className='text-right font-medium'>{value}</dd>
          </div>
        ))}
      </dl>
      {deposit.failureReason && (
        <p className='mt-4 rounded-2xl bg-orange-50 p-4 text-xs leading-relaxed text-orange-800'>
          {deposit.failureReason}
        </p>
      )}
    </section>
  );
}

export default function FlutterwaveDepositWorkspace() {
  const { notify } = useLiquid();
  const config = useQuery(api.payments.flutterwave.configuration, {});
  const wallet = useQuery(api.wallet.usd.current, {});
  const records = useQuery(api.payments.flutterwave.list, {});
  const create = useMutation(api.payments.flutterwave.create);
  const requestVerification = useMutation(api.payments.flutterwave.requestVerification);

  const [amount, setAmount] = useState('100.00');
  const [scriptReady, setScriptReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<Id<'flutterwaveDeposits'> | null>(null);
  const inFlight = useRef(false);

  const atomic = config ? validateAmount(amount, config) : null;
  const selectedDeposit =
    (selectedId ? records?.find((record) => record.id === selectedId) : null) ??
    records?.[0] ??
    null;
  const canPay = Boolean(
    config?.enabled &&
      config.publicKey &&
      config.emailVerified &&
      wallet?.status === 'ready' &&
      wallet.walletStatus === 'active' &&
      wallet.asset?.status === 'enabled' &&
      scriptReady &&
      atomic !== null,
  );

  async function handleDeposit() {
    if (inFlight.current || !canPay || !config || atomic === null) return;
    inFlight.current = true;
    setBusy(true);
    setError('');

    try {
      if (!window.FlutterwaveCheckout) {
        throw new Error('Flutterwave checkout has not finished loading. Try again.');
      }

      const requestKey = crypto.randomUUID().replace(/-/g, '');
      const result = await create({ amount, requestKey });
      setSelectedId(result.deposit.id);

      if (result.deposit.status === 'succeeded' && result.deposit.ledgerCredited) {
        notify({
          type: 'success',
          title: 'Deposit already credited',
          message: 'This request has already been completed.',
        });
        return;
      }

      let callbackReceived = false;
      window.FlutterwaveCheckout({
        public_key: result.publicKey,
        payload_hash: result.payloadHash,
        tx_ref: result.deposit.txRef,
        amount: Number(result.amount),
        currency: 'USD',
        payment_options: 'card',
        customer: {
          email: result.customerEmail,
          name: result.customerName || undefined,
        },
        customizations: {
          title: 'Netro AI',
          description: 'USD wallet deposit',
        },
        callback: (response) => {
          callbackReceived = true;
          if (!response.transaction_id) {
            setError('Checkout closed without a transaction ID. If payment completed, the webhook will still be checked.');
            return;
          }
          void requestVerification({
            depositId: result.deposit.id,
            transactionId: String(response.transaction_id),
          })
            .then(() => {
              notify({
                type: 'success',
                title: 'Payment submitted for verification',
                message: 'Your wallet will update after server-side verification.',
              });
            })
            .catch(() => {
              setError('We could not queue verification from the checkout callback. The Flutterwave webhook can still confirm the payment.');
            });
        },
        onclose: () => {
          if (!callbackReceived) {
            setError('Checkout was closed. If you completed payment, wait for the webhook to update your deposit status.');
          }
        },
      });
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : 'Flutterwave checkout could not be started.';
      setError(message);
      notify({ type: 'error', title: 'Unable to start deposit', message });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (config === undefined || wallet === undefined || records === undefined) {
    return (
      <section className='mx-auto w-full max-w-[1120px] space-y-6'>
        <LiquidSkeleton className='h-10 w-64' />
        <LiquidSkeleton className='h-96 rounded-[26px]' />
      </section>
    );
  }

  if (!config || !wallet) {
    return (
      <section className={cardClass}>
        <LiquidEmpty
          type='wallet'
          title='Deposit service unavailable'
          description='Your investor session or USD wallet could not be authorized.'
        />
        <Link href='/wallet' className='mt-4 block text-center text-sm font-medium text-primary'>
          Return to wallet
        </Link>
      </section>
    );
  }

  return (
    <section className='netro-reveal mx-auto w-full min-w-0 max-w-[1120px] space-y-6 lg:space-y-8'>
      <Script
        src='https://checkout.flutterwave.com/v3.js'
        strategy='afterInteractive'
        onReady={() => setScriptReady(true)}
        onError={() => setError('Flutterwave checkout could not be loaded. Check your network and retry.')}
      />

      <header>
        <Link
          href='/wallet'
          prefetch={false}
          className='inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-primary'>
          <ArrowLeft size={16} />
          Back to wallet
        </Link>
        <div className='mt-6 flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <CreditCard size={28} strokeWidth={1.6} aria-hidden='true' />
        </div>
        <h1 className='mt-5 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
          Deposit USD.
        </h1>
        <p className='mt-3 max-w-xl text-sm leading-relaxed text-muted'>
          Pay securely through Flutterwave Inline without leaving Netro AI.
        </p>
      </header>

      <div className='flex items-start gap-3 rounded-[22px] border border-indigo-100 bg-primary-light/60 p-4'>
        <ShieldCheck size={22} className='shrink-0 text-primary' aria-hidden='true' />
        <div>
          <p className='text-sm font-semibold'>Flutterwave USD checkout · Test mode</p>
          <p className='mt-1 text-xs leading-relaxed text-muted'>
            The checkout currency is USD. This environment uses Flutterwave test credentials and credits only the simulated USD_TEST ledger. No real funds are collected.
          </p>
        </div>
      </div>

      <div className='grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start'>
        <section className={cardClass}>
          <h2 className='text-lg font-semibold'>Deposit amount</h2>
          <p className='mt-2 text-xs text-muted'>
            Between {formatUsd(config.minimumAmountAtomic)} and {formatUsd(config.maximumAmountAtomic)}
          </p>
          <div className='mt-6'>
            <label htmlFor='flutterwave-deposit-amount' className='text-xs font-medium'>
              Amount in USD
            </label>
            <div className='mt-2 flex items-center gap-2 rounded-[20px] border border-border bg-surface px-4 py-4 focus-within:border-primary'>
              <span className='text-[28px] font-semibold text-primary'>$</span>
              <input
                id='flutterwave-deposit-amount'
                type='text'
                inputMode='decimal'
                autoComplete='off'
                maxLength={8}
                value={amount}
                disabled={busy || !config.enabled}
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={atomic === null}
                className='w-full min-w-0 bg-transparent text-[30px] font-semibold tracking-tight tabular-nums outline-none disabled:opacity-60'
              />
              <span className='text-xs font-medium text-muted'>USD</span>
            </div>
            <div className='mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4'>
              {presets.map((preset) => (
                <button
                  key={preset}
                  type='button'
                  disabled={busy || !config.enabled}
                  aria-pressed={amount === preset}
                  onClick={() => setAmount(preset)}
                  className={
                    'rounded-full border px-3 py-2.5 text-xs font-medium transition-colors disabled:opacity-50 ' +
                    (amount === preset
                      ? 'border-primary bg-primary-light text-primary'
                      : 'border-border bg-white hover:bg-surface')
                  }>
                  {formatUsd(parseDisplayAmount(preset, 2))}
                </button>
              ))}
            </div>
            {atomic === null && (
              <p className='mt-3 text-xs text-red-600'>
                Enter a valid USD amount within the permitted limits.
              </p>
            )}
          </div>

          <div className='mt-7 flex items-center gap-3 rounded-[22px] border border-border p-4'>
            <span className='flex size-12 shrink-0 items-center justify-center rounded-[16px] bg-primary-light text-primary'>
              <CreditCard size={24} aria-hidden='true' />
            </span>
            <span className='min-w-0 flex-1'>
              <span className='block text-sm font-semibold'>Debit or credit card</span>
              <span className='mt-1 block text-xs text-muted'>Processed by Flutterwave · USD</span>
            </span>
            <CheckCircle2 size={20} className='text-primary' aria-hidden='true' />
          </div>

          <div className='mt-6 rounded-[22px] bg-surface p-5'>
            <p className='text-xs text-muted'>You are paying</p>
            <p className='mt-2 text-3xl font-semibold tracking-tight tabular-nums'>
              {atomic !== null ? formatUsd(atomic) : '—'}
            </p>
            <p className='mt-2 text-xs text-muted'>
              The amount credited is the requested USD amount after successful server verification.
            </p>
          </div>

          {!config.enabled && (
            <p role='status' className='mt-4 rounded-2xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
              {config.disabledReason ?? 'Flutterwave checkout is not configured.'}
            </p>
          )}
          {wallet.status !== 'ready' && (
            <p role='status' className='mt-4 rounded-2xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
              Prepare your USD sandbox wallet before making a test deposit.
              <Link href='/wallet' className='ml-1 font-medium underline'>Open wallet</Link>
            </p>
          )}
          {error && (
            <p role='alert' className='mt-4 rounded-2xl bg-red-50 p-4 text-xs leading-relaxed text-red-700'>
              {error}
            </p>
          )}
          <LiquidButton
            type='button'
            loading={busy}
            loadingLabel='Opening checkout...'
            disabled={!canPay || busy}
            onClick={() => void handleDeposit()}
            className='mt-6 w-full'>
            Pay with Flutterwave
            <ArrowRight size={17} aria-hidden='true' />
          </LiquidButton>
          <p className='mt-4 flex items-center justify-center gap-2 text-[11px] text-muted'>
            <ShieldCheck size={14} aria-hidden='true' />
            Card details are entered in Flutterwave's secure checkout.
          </p>
        </section>

        <div className='min-w-0 space-y-6'>
          {selectedDeposit ? (
            <DepositDetails deposit={selectedDeposit} />
          ) : (
            <section className={cardClass}>
              <LiquidEmpty
                type='activity'
                size='compact'
                title='Payment status'
                description='Start a deposit to see its verification and wallet-credit status.'
              />
            </section>
          )}
          <DepositHistory
            records={records}
            selectedId={selectedDeposit?.id ?? null}
            onSelect={setSelectedId}
          />
        </div>
      </div>

      <div className='flex items-start gap-3 rounded-[22px] border border-border bg-white p-4'>
        <Info size={20} className='shrink-0 text-primary' aria-hidden='true' />
        <p className='text-xs leading-relaxed text-muted'>
          A browser callback never credits your wallet. Flutterwave webhooks and server-side transaction verification confirm the reference, amount, currency and status before the ledger is updated. Repeated callbacks cannot create duplicate credits.
        </p>
      </div>
    </section>
  );
}
