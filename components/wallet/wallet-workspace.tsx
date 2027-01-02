'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';

import { useMutation, useQuery } from 'convex/react';

import { ConvexError } from 'convex/values';
import type { FunctionReturnType } from 'convex/server';

import {
  Wallet,
  Activity,
  ChartNoAxesCombined,
  TrendingUp,
  DollarSign,
  ShieldCheck,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  LockKeyhole,
  Info,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import type { WalletSummaryData } from '@/lib/wallet/types';

import { formatWalletAmount } from '@/lib/wallet/format';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { LiquidEmpty } from '@/components/liquid/liquid-empty';

import { useLiquid } from '@/components/liquid/liquid-provider';

import { useConfirm } from '@/components/liquid/liquid-confirm';

import WalletBalanceCard from './wallet-balance-card';

type WalletActivityResponse = NonNullable<FunctionReturnType<typeof api.activity.list>>;
type WalletActivityItem = WalletActivityResponse['items'][number];

function formatActivityDate(timestamp: number) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(timestamp) + ' UTC';
}

function WalletActivityPreview({ response }: { response: WalletActivityResponse | null | undefined }) {
  if (response === undefined) {
    return <div className='mt-4 space-y-3'><LiquidSkeleton className='h-14' /><LiquidSkeleton className='h-14' /></div>;
  }
  if (response === null) {
    return <p className='mt-4 text-xs text-muted'>Wallet activity is unavailable.</p>;
  }

  const records = response.items.slice(0, 5);
  if (records.length === 0) {
    return (
      <div className='mt-4 rounded-2xl bg-surface p-4'>
        <Activity size={22} className='text-muted' aria-hidden='true' />
        <p className='mt-3 text-xs font-semibold'>No wallet activity yet</p>
        <p className='mt-1 text-[11px] leading-relaxed text-muted'>Deposits, withdrawals, investments and returns will appear here.</p>
      </div>
    );
  }

  return (
    <div className='mt-3 divide-y divide-border/70'>
      {records.map((item: WalletActivityItem) => {
        const amount = item.amountAtomic === null ? null : `${item.direction === 'credit' ? '+' : item.direction === 'debit' ? '−' : ''}$${formatWalletAmount(item.amountAtomic, 2)}`;
        return (
          <div key={item.id} className='flex items-center gap-3 py-3'>
            <div className='flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary'>
              {item.category === 'deposits' ? <ArrowRight size={17} aria-hidden='true' /> : item.category === 'withdrawals' ? <ArrowUpRight size={17} aria-hidden='true' /> : item.category === 'investments' ? <ChartNoAxesCombined size={17} aria-hidden='true' /> : <TrendingUp size={17} aria-hidden='true' />}
            </div>
            <div className='min-w-0 flex-1'>
              <p className='truncate text-xs font-semibold'>{item.title}</p>
              <p className='mt-1 text-[10px] text-muted'>{formatActivityDate(item.timestamp)}</p>
            </div>
            {amount !== null && <p className='shrink-0 text-xs font-semibold tabular-nums'>{amount}</p>}
          </div>
        );
      })}
    </div>
  );
}

const cardClassName =
  'glass-card min-w-0 rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

/* LOADING STATE */

function WalletSkeleton() {
  return (
    <section
      aria-busy='true'
      aria-label='Loading wallet'
      className='mx-auto max-w-[1120px] space-y-6'>
      <LiquidSkeleton className='size-14 rounded-[20px]' />
      <LiquidSkeleton className='h-10 w-64 max-w-full' />
      <LiquidSkeleton className='h-4 w-80 max-w-full' />
      <LiquidSkeleton className='h-[350px] rounded-[30px]' />
      <LiquidSkeleton className='h-36 rounded-[26px]' />
      <LiquidSkeleton className='h-56 rounded-[26px]' />
    </section>
  );
}

/* WALLET PREPARATION */

function WalletPreparation({
  data,
  pending,
  onPrepare,
}: {
  data: WalletSummaryData;
  pending: boolean;
  onPrepare: () => void;
}) {
  const reasons = [
    'Personal USD wallet',
    'Separate accounting records',
    'Zero opening balance',
    'No real-money transactions',
  ];

  return (
    <section className={cardClassName}>
      <div className='mx-auto flex size-20 items-center justify-center rounded-[26px] border border-indigo-100 bg-primary-light text-primary'>
        <Wallet size={36} strokeWidth={1.5} aria-hidden='true' />
      </div>

      <h2 className='mt-5 text-center text-xl font-semibold tracking-tight'>
        Prepare your USD wallet
      </h2>

      <p className='mx-auto mt-2 max-w-sm text-center text-xs leading-relaxed text-muted'>
        Set up your simulated dollar wallet for development and payment testing.
      </p>

      <ul className='mt-6 space-y-3'>
        {reasons.map((reason) => (
          <li key={reason} className='flex items-center gap-3 text-xs'>
            <CheckCircle2
              size={18}
              className='shrink-0 text-primary'
              aria-hidden='true'
            />

            {reason}
          </li>
        ))}
      </ul>

      {!data.canProvision && (
        <p
          role='status'
          className='mt-5 rounded-2xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
          {!data.provisioningEnabled
            ? 'USD wallet preparation is disabled.'
            : 'Wallet preparation requirements are unavailable or your account is restricted.'}
        </p>
      )}

      <LiquidButton
        loading={pending}
        loadingLabel='Preparing wallet...'
        disabled={pending || !data.canProvision}
        onClick={onPrepare}
        className='mt-6 w-full'>
        Prepare wallet
        <ArrowRight size={17} aria-hidden='true' />
      </LiquidButton>
    </section>
  );
}

/* CURRENCY DETAILS */

function WalletCurrency({
  data,
  visible,
}: {
  data: WalletSummaryData;
  visible: boolean;
}) {
  const { asset, balances } = data;

  if (!asset || !balances) {
    return null;
  }

  const total = visible
    ? `$${formatWalletAmount(balances.totalAtomic, asset.decimals)}`
    : '••••••';

  return (
    <section className={cardClassName}>
      <div className='flex items-center justify-between gap-3'>
        <h2 className='text-lg font-semibold'>Wallet currency</h2>

        <span className='text-xs text-muted'>USD</span>
      </div>

      <article className='mt-5 rounded-[22px] border border-border p-4'>
        <div className='flex items-center gap-3'>
          <div className='flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary'>
            <DollarSign size={24} strokeWidth={1.7} aria-hidden='true' />
          </div>

          <div className='min-w-0 flex-1'>
            <h3 className='text-sm font-semibold'>US Dollar</h3>

            <p className='mt-1 text-xs text-muted'>Simulated fiat currency</p>
          </div>

          <span className='text-[11px] font-medium text-muted'>
            {asset.status === 'enabled' ? 'Configured' : 'Disabled'}
          </span>
        </div>

        <div className='mt-5 border-t border-border/70 pt-4'>
          <p className='text-xs text-muted'>Total wallet balance</p>

          <p
            aria-label={visible ? total : 'Amount hidden'}
            className='mt-1 text-2xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]'>
            {total}
          </p>
        </div>

        <dl className='mt-5 space-y-3 border-t border-border/70 pt-4 text-xs'>
          {[
            ['Currency code', 'USD'],
            ['Accounting precision', '2 decimals'],
            ['Environment', 'Sandbox'],
            ['Redemption value', 'None'],
          ].map(([label, value]) => (
            <div key={label} className='flex justify-between gap-3'>
              <dt className='text-muted'>{label}</dt>

              <dd className='font-medium'>{value}</dd>
            </div>
          ))}
        </dl>
      </article>
    </section>
  );
}

/* WALLET INFORMATION */

function WalletStatusCard({ data }: { data: WalletSummaryData }) {
  const restricted =
    data.walletStatus === 'frozen' || data.walletStatus === 'closed';

  const status =
    data.walletStatus === 'frozen'
      ? 'Frozen'
      : data.walletStatus === 'closed'
        ? 'Closed'
        : data.status === 'ready'
          ? 'Prepared'
          : 'Not prepared';

  return (
    <section className={cardClassName}>
      <h2 className='text-lg font-semibold'>Wallet information</h2>

      <dl className='mt-5 divide-y divide-border/70'>
        {[
          ['Wallet status', status],
          ['Default currency', 'USD'],
          ['Environment', 'Development'],
          ['Live payments', 'Disabled'],
          [
            'Created',
            data.walletCreatedAt !== null
              ? new Intl.DateTimeFormat('en-GB', {
                  dateStyle: 'medium',
                  timeZone: 'UTC',
                }).format(data.walletCreatedAt)
              : '—',
          ],
        ].map(([label, value]) => (
          <div
            key={label}
            className='flex items-center justify-between gap-3 py-3 text-xs'>
            <dt className='text-muted'>{label}</dt>

            <dd className='text-right font-medium'>{value}</dd>
          </div>
        ))}
      </dl>

      {restricted && (
        <div className='mt-4 flex items-start gap-2 rounded-2xl bg-amber-50 p-4'>
          <LockKeyhole
            size={17}
            className='shrink-0 text-amber-700'
            aria-hidden='true'
          />

          <p className='text-xs leading-relaxed text-amber-800'>
            This wallet is restricted. Existing balances remain visible.
          </p>
        </div>
      )}

      <Link
        href='/profile/verification'
        prefetch={false}
        className='mt-5 flex items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-primary-light/60 p-4'>
        <div className='flex min-w-0 items-center gap-3'>
          <ShieldCheck
            size={23}
            className='shrink-0 text-primary'
            aria-hidden='true'
          />

          <div>
            <p className='text-xs font-semibold'>Identity verification</p>

            <p className='mt-1 text-[11px] text-muted'>
              Manage your verification application.
            </p>
          </div>
        </div>

        <ArrowUpRight
          size={16}
          className='shrink-0 text-primary'
          aria-hidden='true'
        />
      </Link>
    </section>
  );
}

/* MAIN WALLET WORKSPACE */

export default function WalletWorkspace() {
  const { notify } = useLiquid();
  const confirm = useConfirm();

  const data = useQuery(api.wallet.usd.current, {});
  const activity = useQuery(api.activity.list, { category: 'financial', limit: 20 });

  const prepare = useMutation(api.wallet.usd.prepare);

  const [visible, setVisible] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const inFlight = useRef(false);

  async function handlePrepare() {
    if (inFlight.current || !data?.canProvision) {
      return;
    }

    inFlight.current = true;

    setPending(true);
    setError('');

    try {
      const approved = await confirm({
        title: 'Prepare your USD wallet?',

        description:
          'This creates an empty simulated dollar wallet. No real funds will be deposited.',

        variant: 'default',

        confirmLabel: 'Prepare wallet',
        cancelLabel: 'Cancel',

        details: [
          {
            label: 'Currency',
            value: 'USD',
          },
          {
            label: 'Opening balance',
            value: '$0.00',
          },
          {
            label: 'Environment',
            value: 'Sandbox',
          },
        ],
      });

      if (!approved) return;

      const result = await prepare({});

      notify({
        type: 'success',

        title: result.created
          ? 'USD wallet prepared'
          : 'USD wallet already prepared',

        message:
          'Your simulated wallet is ready. Live payments remain disabled.',
      });
    } catch (error) {
      const message =
        error instanceof ConvexError && typeof error.data === 'string'
          ? error.data
          : 'Wallet preparation could not be confirmed. Check your wallet status before retrying.';

      setError(message);

      notify({
        type: 'error',
        title: 'Unable to prepare wallet',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (data === undefined) {
    return <WalletSkeleton />;
  }

  if (data === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Your wallet information is unavailable.
      </p>
    );
  }

  return (
    <section
      aria-labelledby='wallet-heading'
      className='netro-reveal mx-auto w-full min-w-0 max-w-[1120px] space-y-6 lg:space-y-8'>
      <header>
        <div className='flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <Wallet size={28} strokeWidth={1.6} aria-hidden='true' />
        </div>

        <div className='mt-5 text-xs font-medium text-primary'>
          Financial workspace
        </div>

        <h1
          id='wallet-heading'
          className='mt-2 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
          Your wallet.
        </h1>

        <p className='mt-3 max-w-xl text-sm leading-relaxed text-muted'>
          Manage your USD balance, payment records and financial activity.
        </p>
      </header>

      <div className='grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start'>
        <div className='min-w-0 space-y-6'>
          <WalletBalanceCard
            data={data}
            visible={visible}
            onToggleVisibility={() => setVisible((previous) => !previous)}
          />

          {data.status === 'not_provisioned' && (
            <WalletPreparation
              data={data}
              pending={pending}
              onPrepare={handlePrepare}
            />
          )}

          {data.status === 'unavailable' && (
            <section className={cardClassName}>
              <LiquidEmpty
                type='wallet'
                size='compact'
                title='USD wallet unavailable'
                description='The sandbox USD asset has not been initialized.'
              />
            </section>
          )}

          {data.status === 'ready' && (
            <WalletCurrency data={data} visible={visible} />
          )}

          {error && (
            <p
              role='alert'
              className='rounded-2xl border border-red-100 bg-red-50 p-4 text-xs leading-relaxed text-red-700'>
              {error}
            </p>
          )}
        </div>

        <div className='min-w-0 space-y-6'>
          <WalletStatusCard data={data} />

          <section className={cardClassName}>
            <div className='flex items-center justify-between gap-3'>
              <h2 className='text-lg font-semibold'>Wallet activity</h2>
              <Link href='/activity' prefetch={false} className='inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:text-primary-hover'>
                View all <ArrowUpRight size={13} aria-hidden='true' />
              </Link>
            </div>
            <WalletActivityPreview response={activity} />
          </section>
        </div>
      </div>

      <div className='flex items-start gap-3 rounded-[24px] border border-indigo-100 bg-primary-light/60 p-5'>
        <Info size={23} className='shrink-0 text-primary' aria-hidden='true' />

        <div>
          <h2 className='text-sm font-semibold'>
            Development financial environment
          </h2>

          <p className='mt-2 text-xs leading-relaxed text-muted'>
            USD balances are simulated accounting records with no monetary or
            redemption value. Real deposits, withdrawals and investment funding
            remain disabled.
          </p>
        </div>
      </div>
    </section>
  );
}
