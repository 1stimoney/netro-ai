'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';

import {
  Wallet,
  Coins,
  ShieldCheck,
  ArrowRight,
  ArrowUpRight,
  LockKeyhole,
  CheckCircle2,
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

const cardClassName =
  'glass-card min-w-0 rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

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
    'Unique investor-owned wallet',
    'Separate accounting records',
    'Zero opening balances',
    'No real-money transactions',
  ];

  return (
    <section aria-labelledby='wallet-setup-heading' className={cardClassName}>
      <div className='mx-auto flex size-20 items-center justify-center rounded-[26px] border border-indigo-100 bg-primary-light text-primary'>
        <Wallet size={36} strokeWidth={1.5} aria-hidden='true' />
      </div>

      <h2
        id='wallet-setup-heading'
        className='mt-5 text-center text-xl font-semibold tracking-tight'>
        Prepare your wallet
      </h2>

      <p className='mx-auto mt-2 max-w-sm text-center text-xs leading-relaxed text-muted'>
        Create your personal development wallet. No real money or cryptocurrency
        will be deposited.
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
            ? 'Development wallet preparation is disabled.'
            : data.asset?.status === 'disabled'
              ? 'The development asset is disabled.'
              : 'Wallet preparation requirements or platform accounting records are unavailable.'}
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

function WalletAssets({
  data,
  visible,
}: {
  data: WalletSummaryData;
  visible: boolean;
}) {
  const { asset, balances } = data;

  if (!asset || !balances) return null;

  const total = visible
    ? formatWalletAmount(balances.totalAtomic, asset.decimals)
    : '••••••';

  return (
    <section aria-labelledby='wallet-assets-heading' className={cardClassName}>
      <div className='flex items-center justify-between gap-3'>
        <h2 id='wallet-assets-heading' className='text-lg font-semibold'>
          Wallet assets
        </h2>

        <span className='text-xs text-muted'>1 asset</span>
      </div>

      <article className='mt-5 rounded-[22px] border border-border p-4'>
        <div className='flex items-start gap-3'>
          <div className='flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary'>
            <Coins size={24} strokeWidth={1.7} aria-hidden='true' />
          </div>

          <div className='min-w-0 flex-1'>
            <h3 className='text-sm font-semibold'>{asset.symbol}</h3>

            <p className='mt-1 text-xs leading-relaxed text-muted'>
              {asset.name}
            </p>
          </div>

          <span className='shrink-0 text-[11px] font-medium text-muted'>
            {asset.status === 'enabled' ? 'Configured' : 'Disabled'}
          </span>
        </div>

        <div className='mt-5 border-t border-border/70 pt-4'>
          <p className='text-xs text-muted'>Total wallet balance</p>

          <p
            aria-label={visible ? total : 'Amount hidden'}
            className='mt-1 text-2xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]'>
            {total}
            <span className='ml-2 text-xs font-medium text-muted'>
              {asset.symbol}
            </span>
          </p>
        </div>

        <dl className='mt-5 space-y-3 border-t border-border/70 pt-4 text-xs'>
          <div className='flex justify-between gap-3'>
            <dt className='text-muted'>Network</dt>
            <dd className='font-medium'>
              {asset.networkKey === 'synthetic'
                ? 'Synthetic'
                : asset.networkKey}
            </dd>
          </div>

          <div className='flex justify-between gap-3'>
            <dt className='text-muted'>Decimal precision</dt>

            <dd className='font-medium'>{asset.decimals}</dd>
          </div>

          <div className='flex justify-between gap-3'>
            <dt className='text-muted'>Monetary value</dt>
            <dd className='font-medium'>None</dd>
          </div>
        </dl>
      </article>
    </section>
  );
}

function WalletStatusCard({ data }: { data: WalletSummaryData }) {
  const walletStatus = data.walletStatus;

  const statusLabel =
    walletStatus === 'frozen'
      ? 'Frozen'
      : walletStatus === 'closed'
        ? 'Closed'
        : walletStatus === 'active'
          ? 'Prepared'
          : 'Not prepared';

  return (
    <section className={cardClassName}>
      <h2 className='text-lg font-semibold'>Wallet information</h2>

      <dl className='mt-5 divide-y divide-border/70'>
        {[
          {
            label: 'Wallet status',
            value: statusLabel,
          },
          {
            label: 'Environment',
            value: 'Development',
          },
          {
            label: 'Financial services',
            value: 'Disabled',
          },
          {
            label: 'Created',
            value:
              data.walletCreatedAt !== null
                ? new Intl.DateTimeFormat('en-GB', {
                    dateStyle: 'medium',
                    timeZone: 'UTC',
                  }).format(new Date(data.walletCreatedAt))
                : '—',
          },
        ].map((item) => (
          <div
            key={item.label}
            className='flex items-center justify-between gap-3 py-3 text-xs'>
            <dt className='text-muted'>{item.label}</dt>

            <dd className='text-right font-medium'>{item.value}</dd>
          </div>
        ))}
      </dl>

      {(walletStatus === 'frozen' || walletStatus === 'closed') && (
        <div
          role='status'
          className='mt-4 flex items-start gap-2 rounded-2xl bg-amber-50 p-4'>
          <LockKeyhole
            size={17}
            className='shrink-0 text-amber-700'
            aria-hidden='true'
          />

          <p className='text-xs leading-relaxed text-amber-800'>
            This wallet is restricted. Existing recorded balances remain
            visible.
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

export default function WalletWorkspace() {
  const { notify } = useLiquid();
  const confirm = useConfirm();

  const data = useQuery(api.wallet.provisioning.current, {});

  const prepare = useMutation(api.wallet.provisioning.prepare);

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
        title: 'Prepare your digital wallet?',

        description:
          'This creates an empty development wallet and its accounting records. It does not activate financial services or deposit real funds.',

        variant: 'default',

        confirmLabel: 'Prepare wallet',
        cancelLabel: 'Cancel',

        details: [
          {
            label: 'Opening balance',
            value: 'Zero',
          },
          {
            label: 'Environment',
            value: 'Synthetic development',
          },
        ],
      });

      if (!approved) return;

      const result = await prepare({});

      notify({
        type: 'success',

        title: result.created ? 'Wallet prepared' : 'Wallet already prepared',

        message:
          'Your development wallet records are available. Financial services remain disabled.',
      });
    } catch (error) {
      const message =
        error instanceof ConvexError && typeof error.data === 'string'
          ? error.data
          : 'Wallet preparation could not be confirmed. Check your current wallet status before retrying.';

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
          Manage your recorded wallet assets, accounting balances and financial
          activity.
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
                title='Wallet service unavailable'
                description='The development wallet asset has not been initialized or its configuration is unavailable.'
              />
            </section>
          )}

          {data.status === 'ready' && (
            <WalletAssets data={data} visible={visible} />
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

          <section
            aria-labelledby='wallet-activity-heading'
            className={cardClassName}>
            <h2 id='wallet-activity-heading' className='text-lg font-semibold'>
              Wallet activity
            </h2>

            <LiquidEmpty
              type='activity'
              size='compact'
              title='Transaction history'
              description='Detailed financial transaction history will become available in a later update.'
            />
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
            TEST balances are synthetic accounting units with no monetary or
            redemption value. Wallet preparation does not authorize deposits,
            withdrawals or investment funding.
          </p>
        </div>
      </div>
    </section>
  );
}
