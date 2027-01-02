'use client';

import { useRef, useState, useSyncExternalStore } from 'react';

import Link from 'next/link';

import { useMutation, useQuery } from 'convex/react';

import { ConvexError } from 'convex/values';

import type { FunctionReturnType } from 'convex/server';

import {
  ArrowLeft,
  ArrowRight,
  CreditCard,
  ShieldCheck,
  FlaskConical,
  Clock3,
  CheckCircle2,
  Info,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import type { Id } from '@/convex/_generated/dataModel';

import type { WalletSummaryData } from '@/lib/wallet/types';

import {
  parseDisplayAmount,
  parseAtomic,
  formatAtomicAmount,
} from '@/convex/wallet/amounts';

import { formatWalletAmount } from '@/lib/wallet/format';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { LiquidEmpty } from '@/components/liquid/liquid-empty';

import { useConfirm } from '@/components/liquid/liquid-confirm';

import { useLiquid } from '@/components/liquid/liquid-provider';

/* TYPES AND CONFIGURATION */

type CheckoutConfig = NonNullable<
  FunctionReturnType<typeof api.payments.checkout.configuration>
>;

type Deposit = NonNullable<
  FunctionReturnType<typeof api.payments.deposits.get>
>;

type DepositDraft = {
  amount: string;
  requestKey: string;
};

const PRESETS = ['100.00', '250.00', '500.00', '1000.00'];

const cardClass =
  'glass-card min-w-0 rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

const DRAFT_EVENT = 'netro-deposit-draft-changed';

const STORAGE_UNAVAILABLE = '__storage_unavailable__';

const statusLabels: Record<Deposit['status'], string> = {
  pending: 'Pending',
  succeeded: 'Simulation successful',
  declined: 'Declined',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

const statusStyles: Record<Deposit['status'], string> = {
  pending: 'bg-amber-50 text-amber-800',
  succeeded: 'bg-emerald-50 text-emerald-700',
  declined: 'bg-red-50 text-red-700',
  cancelled: 'bg-gray-100 text-gray-600',
  expired: 'bg-gray-100 text-gray-600',
};

/* AMOUNT HELPERS */

function formatUsd(value: string) {
  return `$${formatWalletAmount(value, 2)}`;
}

function validateAmount(value: string, config: CheckoutConfig) {
  try {
    const atomic = parseDisplayAmount(value, 2);

    const amount = parseAtomic(atomic);

    if (
      amount < parseAtomic(config.minimumAmountAtomic) ||
      amount > parseAtomic(config.maximumAmountAtomic)
    ) {
      return null;
    }

    return atomic;
  } catch {
    return null;
  }
}

function formatDate(value: number) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(value);
}

/* RETRY STORAGE */

function subscribeDraft(callback: () => void) {
  window.addEventListener(DRAFT_EVENT, callback);

  window.addEventListener('storage', callback);

  return () => {
    window.removeEventListener(DRAFT_EVENT, callback);

    window.removeEventListener('storage', callback);
  };
}

function readDraftStorage(key: string) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return STORAGE_UNAVAILABLE;
  }
}

function writeDraftStorage(key: string, value: string | null) {
  if (value === null) {
    window.sessionStorage.removeItem(key);
  } else {
    window.sessionStorage.setItem(key, value);
  }

  window.dispatchEvent(new Event(DRAFT_EVENT));
}

function parseDraft(
  raw: string | null,
  config: CheckoutConfig,
): DepositDraft | null {
  if (!raw) return null;

  try {
    const value: unknown = JSON.parse(raw);

    if (
      typeof value !== 'object' ||
      value === null ||
      !('amount' in value) ||
      !('requestKey' in value) ||
      typeof value.amount !== 'string' ||
      typeof value.requestKey !== 'string' ||
      !/^[a-f0-9]{32}$/.test(value.requestKey) ||
      validateAmount(value.amount, config) === null
    ) {
      return null;
    }

    return {
      amount: value.amount,
      requestKey: value.requestKey,
    };
  } catch {
    return null;
  }
}

function serverSnapshot() {
  return null;
}

/* LOADING STATE */

function DepositSkeleton() {
  return (
    <section aria-busy='true' className='mx-auto max-w-[1120px] space-y-6'>
      <LiquidSkeleton className='h-4 w-28' />
      <LiquidSkeleton className='h-10 w-64' />
      <LiquidSkeleton className='h-4 w-80 max-w-full' />
      <LiquidSkeleton className='h-[420px] rounded-[26px]' />
      <LiquidSkeleton className='h-56 rounded-[26px]' />
    </section>
  );
}

/* DEPOSIT STATUS */

function DepositStatus({ status }: { status: Deposit['status'] }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${statusStyles[status]}`}>
      {statusLabels[status]}
    </span>
  );
}

/* ACTIVE CHECKOUT */

function CheckoutDetails({ deposit }: { deposit: Deposit }) {
  const successful = deposit.status === 'succeeded';

  const Icon = successful ? CheckCircle2 : Clock3;

  return (
    <section aria-live='polite' className={cardClass}>
      <div className='flex items-center justify-between gap-3'>
        <h2 className='text-lg font-semibold'>Payment status</h2>

        <DepositStatus status={deposit.status} />
      </div>

      <div className='mt-6 rounded-[24px] bg-surface p-5'>
        <Icon
          size={28}
          strokeWidth={1.6}
          className='text-primary'
          aria-hidden='true'
        />

        <p className='mt-4 text-xs text-muted'>Requested deposit</p>

        <p className='mt-1 text-[34px] font-semibold tracking-[-0.045em] tabular-nums [overflow-wrap:anywhere]'>
          {formatUsd(deposit.amountAtomic)}
        </p>

        <p className='mt-2 text-xs leading-relaxed text-muted'>
          {deposit.ledgerCredited
            ? `${formatUsd(deposit.amountAtomic)} has been credited to your simulated USD wallet. No real funds were received.`
            : deposit.status === 'pending'
              ? 'Waiting for the development operator to resolve this simulated payment.'
              : successful
                ? 'The simulated payment succeeded. Awaiting reconciliation and wallet credit.'
                : 'This simulated payment has ended without crediting your wallet.'}
        </p>
      </div>

      <dl className='mt-5 space-y-4 text-xs'>
        <div>
          <dt className='text-muted'>Payment reference</dt>

          <dd className='mt-1 break-all font-medium'>{deposit.reference}</dd>
        </div>

        <div>
          <dt className='text-muted'>Deposit ID</dt>

          <dd className='mt-1 break-all font-mono text-[11px]'>{deposit.id}</dd>
        </div>

        {[
          ['Payment method', 'Simulated card'],
          ['Created (UTC)', formatDate(deposit.createdAt)],
          ['Deadline (UTC)', formatDate(deposit.expiresAt)],
          ['Real settlement', 'Not verified'],
          ['Simulated wallet credited', deposit.ledgerCredited ? 'Yes' : 'No'],
        ].map(([label, value]) => (
          <div key={label} className='flex justify-between gap-3'>
            <dt className='text-muted'>{label}</dt>

            <dd className='text-right font-medium'>{value}</dd>
          </div>
        ))}
      </dl>

      {deposit.status === 'pending' && (
        <p className='mt-5 rounded-2xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
          The server will reject successful resolution after the deadline.
          Expiry must currently be recorded by the development operator.
        </p>
      )}
    </section>
  );
}

/* DEPOSIT HISTORY */

function DepositHistory({
  records,
  selectedId,
  onSelect,
}: {
  records: Deposit[] | null | undefined;
  selectedId: Id<'deposits'> | null;
  onSelect: (id: Id<'deposits'>) => void;
}) {
  return (
    <section className={cardClass}>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h2 className='text-lg font-semibold'>Recent deposits</h2>
        <div className='flex items-center gap-3'>
          <Link href='/activity' prefetch={false} className='text-xs font-semibold text-primary hover:text-primary-hover'>Full activity</Link>
          <span className='text-xs text-muted'>Latest 30</span>
        </div>
      </div>

      {records === undefined ? (
        <div className='mt-5 space-y-3'>
          <LiquidSkeleton className='h-16' />
          <LiquidSkeleton className='h-16' />
        </div>
      ) : records === null ? (
        <p className='mt-5 text-xs text-muted'>
          Deposit history is unavailable.
        </p>
      ) : records.length === 0 ? (
        <LiquidEmpty
          type='activity'
          size='compact'
          title='No deposit requests'
          description='Your simulated deposit requests will appear here.'
        />
      ) : (
        <div className='mt-4 divide-y divide-border/70'>
          {records.map((record) => (
            <button
              key={record.id}
              type='button'
              aria-pressed={selectedId === record.id}
              onClick={() => onSelect(record.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-2 py-4 text-left transition-colors hover:bg-surface ${
                selectedId === record.id ? 'bg-primary-light/60' : ''
              }`}>
              <div className='flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary'>
                <CreditCard size={19} aria-hidden='true' />
              </div>

              <div className='min-w-0 flex-1'>
                <p className='text-sm font-semibold tabular-nums'>
                  {formatUsd(record.amountAtomic)}
                </p>

                <p className='mt-1 text-[11px] text-muted'>
                  {formatDate(record.createdAt)}
                </p>
              </div>

              <DepositStatus status={record.status} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/* DEPOSIT FORM AND CHECKOUT */

function DepositContent({
  config,
  wallet,
}: {
  config: CheckoutConfig;
  wallet: WalletSummaryData;
}) {
  const { notify } = useLiquid();
  const confirm = useConfirm();

  const create = useMutation(api.payments.deposits.create);

  const records = useQuery(api.payments.deposits.list, {});

  const [selectedId, setSelectedId] = useState<Id<'deposits'> | null>(null);

  const selected = useQuery(
    api.payments.deposits.get,
    selectedId ? { depositId: selectedId } : 'skip',
  );

  const [amount, setAmount] = useState('100.00');

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState('');

  const inFlight = useRef(false);

  const storageKey = `netro:mock-deposit:v1:${config.investorId}`;

  const rawDraft = useSyncExternalStore(
    subscribeDraft,
    () => readDraftStorage(storageKey),
    serverSnapshot,
  );

  const draft = parseDraft(rawDraft, config);

  const storageAvailable = rawDraft !== STORAGE_UNAVAILABLE;

  const invalidDraft = rawDraft !== null && storageAvailable && draft === null;

  const effectiveAmount = draft?.amount ?? amount;

  const atomic = validateAmount(effectiveAmount, config);

  const canCreate =
    config.enabled &&
    config.emailVerified &&
    wallet.status === 'ready' &&
    wallet.walletStatus === 'active' &&
    wallet.asset?.status === 'enabled';

  const activeDeposit = selectedId ? selected : (records?.[0] ?? null);

  /* CREATE OR RETRY DEPOSIT */

  async function handleCreate() {
    if (
      inFlight.current ||
      !canCreate ||
      !storageAvailable ||
      invalidDraft ||
      atomic === null
    ) {
      return;
    }

    inFlight.current = true;

    setBusy(true);
    setError('');

    try {
      const approved = await confirm({
        title: draft ? 'Retry deposit request?' : 'Create simulated deposit?',

        description:
          'This records a sandbox card payment request only. No money will be charged.',

        confirmLabel: draft ? 'Retry request' : 'Create request',

        cancelLabel: 'Cancel',

        details: [
          {
            label: 'Amount',
            value: formatUsd(atomic),
          },
          {
            label: 'Payment method',
            value: 'Simulated card',
          },
          {
            label: 'Environment',
            value: 'Sandbox',
          },
        ],
      });

      if (!approved) return;

      // Check that the stored attempt has not changed
      // while the confirmation dialog was open.

      if (readDraftStorage(storageKey) !== rawDraft) {
        throw new Error(
          'Deposit retry record changed. Review it and try again.',
        );
      }

      const attempt: DepositDraft = draft ?? {
        amount: formatAtomicAmount(atomic, 2),

        requestKey: crypto.randomUUID().replace(/-/g, ''),
      };

      // Persist before sending the mutation.
      // Do not submit if retry storage fails.

      writeDraftStorage(storageKey, JSON.stringify(attempt));

      const result = await create({
        amount: attempt.amount,
        requestKey: attempt.requestKey,
      });

      setSelectedId(result.deposit.id);

      // Clear the retry record only after the
      // server confirms the deposit exists.

      try {
        if (readDraftStorage(storageKey) === JSON.stringify(attempt)) {
          writeDraftStorage(storageKey, null);
        }
      } catch {
        setError(
          'Request recorded, but the local retry record could not be cleared.',
        );
      }

      notify({
        type: 'success',

        title: result.created
          ? 'Test deposit created'
          : 'Existing deposit recovered',

        message: 'No real payment has been processed.',
      });
    } catch (error) {
      const message =
        error instanceof ConvexError && typeof error.data === 'string'
          ? error.data
          : 'Deposit creation could not be confirmed. Review your history and retry the same request.';

      setError(message);

      notify({
        type: 'error',
        title: 'Unable to confirm deposit',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  /* DISCARD LOCAL RETRY RECORD */

  async function discardDraft() {
    if (inFlight.current || rawDraft === null || !storageAvailable) {
      return;
    }

    inFlight.current = true;
    setBusy(true);

    try {
      const approved = await confirm({
        title: 'Discard local retry record?',

        description:
          'Review your recent deposits first. Removing this retry record does not cancel a request already received by the server. A new request may create another deposit.',

        variant: 'warning',

        confirmLabel: 'Discard retry record',
        cancelLabel: 'Keep record',
      });

      if (!approved) return;

      if (readDraftStorage(storageKey) !== rawDraft) {
        setError('The retry record changed. Review it before discarding.');

        return;
      }

      writeDraftStorage(storageKey, null);

      setError('');
    } catch {
      setError('The local retry record could not be removed.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section className='netro-reveal mx-auto w-full min-w-0 max-w-[1120px] space-y-6 lg:space-y-8'>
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
          Deposit funds.
        </h1>

        <p className='mt-3 max-w-xl text-sm leading-relaxed text-muted'>
          Create and track simulated USD card deposit requests.
        </p>
      </header>

      <div className='flex items-start gap-3 rounded-[22px] border border-indigo-100 bg-primary-light/60 p-4'>
        <FlaskConical
          size={22}
          className='shrink-0 text-primary'
          aria-hidden='true'
        />

        <div>
          <p className='text-sm font-semibold'>Development sandbox</p>

          <p className='mt-1 text-xs leading-relaxed text-muted'>
            Only simulated wallet credits are supported. No real payments or
            card credentials are involved.
          </p>
        </div>
      </div>

      <div className='grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start'>
        <section className={cardClass}>
          <h2 className='text-lg font-semibold'>Deposit amount</h2>

          <p className='mt-2 text-xs text-muted'>
            Between {formatUsd(config.minimumAmountAtomic)} and{' '}
            {formatUsd(config.maximumAmountAtomic)}
          </p>

          <form
            className='mt-6'
            onSubmit={(event) => {
              event.preventDefault();
              void handleCreate();
            }}>
            <label htmlFor='deposit-amount' className='text-xs font-medium'>
              Amount in USD
            </label>

            <div className='mt-2 flex min-w-0 items-center gap-2 rounded-[20px] border border-border bg-surface px-4 py-4 focus-within:border-primary'>
              <span className='text-[28px] font-semibold text-primary'>$</span>

              <input
                id='deposit-amount'
                type='text'
                inputMode='decimal'
                autoComplete='off'
                maxLength={8}
                value={effectiveAmount}
                disabled={
                  busy ||
                  draft !== null ||
                  invalidDraft ||
                  !storageAvailable ||
                  !canCreate
                }
                onChange={(event) => setAmount(event.target.value)}
                aria-invalid={atomic === null}
                className='w-full min-w-0 bg-transparent text-[30px] font-semibold tracking-tight tabular-nums outline-none disabled:opacity-60'
              />

              <span className='text-xs font-medium text-muted'>USD</span>
            </div>

            <div className='mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4'>
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type='button'
                  disabled={
                    busy ||
                    draft !== null ||
                    invalidDraft ||
                    !storageAvailable ||
                    !canCreate
                  }
                  aria-pressed={effectiveAmount === preset}
                  onClick={() => setAmount(preset)}
                  className={`rounded-full border px-3 py-2.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                    effectiveAmount === preset
                      ? 'border-primary bg-primary-light text-primary'
                      : 'border-border bg-white hover:bg-surface'
                  }`}>
                  {formatUsd(parseDisplayAmount(preset, 2))}
                </button>
              ))}
            </div>

            {atomic === null && (
              <p className='mt-3 text-xs text-red-600'>
                Enter a permitted USD amount with up to two decimal places.
              </p>
            )}

            <h3 className='mt-7 text-xs font-medium'>Payment method</h3>

            <div className='mt-3 flex items-center gap-3 rounded-[22px] border border-indigo-200 bg-primary-light/60 p-4'>
              <div className='flex size-12 shrink-0 items-center justify-center rounded-[16px] bg-white text-primary'>
                <CreditCard size={24} strokeWidth={1.7} aria-hidden='true' />
              </div>

              <div className='min-w-0 flex-1'>
                <p className='text-sm font-semibold'>Debit or credit card</p>

                <p className='mt-1 text-xs text-muted'>
                  Mock payment simulation
                </p>
              </div>

              <CheckCircle2
                size={20}
                className='text-primary'
                aria-hidden='true'
              />
            </div>

            <div className='mt-6 rounded-[22px] bg-surface p-5'>
              <p className='text-xs text-muted'>Requested deposit</p>

              <p className='mt-2 text-3xl font-semibold tracking-tight tabular-nums'>
                {atomic !== null ? formatUsd(atomic) : '—'}
              </p>

              <p className='mt-2 text-xs text-muted'>
                No actual charges or processing fees.
              </p>
            </div>

            {draft && (
              <p className='mt-4 rounded-2xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
                A previous submission is awaiting confirmation. Retry using the
                original request key or review your history before discarding
                the retry record.
              </p>
            )}

            {invalidDraft && (
              <p role='alert' className='mt-4 text-xs text-red-600'>
                The saved retry record is invalid. Review your history before
                discarding it.
              </p>
            )}

            {!storageAvailable && (
              <p role='alert' className='mt-4 text-xs text-red-600'>
                Browser session storage is unavailable. Deposits are disabled to
                protect retries.
              </p>
            )}

            {!canCreate && (
              <div className='mt-4 rounded-2xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
                {!config.enabled
                  ? 'Simulated payments are disabled.'
                  : !config.emailVerified
                    ? 'Email verification is required.'
                    : 'An active, prepared USD wallet is required.'}

                <Link
                  href='/wallet'
                  className='mt-2 block font-medium underline'>
                  View wallet
                </Link>
              </div>
            )}

            {error && (
              <p
                role='alert'
                className='mt-4 rounded-2xl bg-red-50 p-4 text-xs leading-relaxed text-red-700'>
                {error}
              </p>
            )}

            <LiquidButton
              type='submit'
              loading={busy}
              loadingLabel='Processing...'
              disabled={
                !canCreate ||
                !storageAvailable ||
                invalidDraft ||
                atomic === null
              }
              className='mt-6 w-full'>
              {draft ? 'Retry test deposit' : 'Create test deposit'}

              <ArrowRight size={17} />
            </LiquidButton>

            {rawDraft !== null && storageAvailable && (
              <LiquidButton
                variant='secondary'
                disabled={busy}
                onClick={discardDraft}
                className='mt-3 w-full'>
                Discard local retry record
              </LiquidButton>
            )}

            <p className='mt-4 flex items-center justify-center gap-2 text-[11px] text-muted'>
              <ShieldCheck size={15} />
              Sandbox only · No card details required
            </p>
          </form>
        </section>

        <div className='min-w-0 space-y-6'>
          {activeDeposit === undefined ? (
            <LiquidSkeleton className='h-64 rounded-[26px]' />
          ) : activeDeposit ? (
            <CheckoutDetails deposit={activeDeposit} />
          ) : (
            <section className={cardClass}>
              <LiquidEmpty
                type='wallet'
                size='compact'
                title='Payment status'
                description='Create or select a deposit request to view its status.'
              />
            </section>
          )}

          <DepositHistory
            records={records}
            selectedId={activeDeposit?.id ?? null}
            onSelect={setSelectedId}
          />
        </div>
      </div>

      <div className='flex items-start gap-3 rounded-[22px] border border-border bg-white p-4'>
        <Info size={20} className='shrink-0 text-primary' aria-hidden='true' />

        <p className='text-xs leading-relaxed text-muted'>
          Successful simulated payments are credited only after payment
          verification and settlement reconciliation. All credited balances
          remain development-only and have no monetary or redemption value.
        </p>
      </div>
    </section>
  );
}

/* AUTHENTICATED WORKSPACE */

export default function DepositWorkspace() {
  const config = useQuery(api.payments.checkout.configuration, {});

  const wallet = useQuery(api.wallet.usd.current, {});

  if (config === undefined || wallet === undefined) {
    return <DepositSkeleton />;
  }

  if (!config || !wallet) {
    return (
      <section className={cardClass}>
        <LiquidEmpty
          type='wallet'
          title='Deposit service unavailable'
          description='Your payment configuration could not be authorized.'
        />

        <Link
          href='/wallet'
          className='mt-4 block text-center text-sm font-medium text-primary'>
          Return to wallet
        </Link>
      </section>
    );
  }

  return (
    <DepositContent key={config.investorId} config={config} wallet={wallet} />
  );
}
