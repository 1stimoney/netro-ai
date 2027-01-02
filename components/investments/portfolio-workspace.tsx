'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';

import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  ChartNoAxesCombined,
  Clock3,
  Layers3,
  TrendingUp,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { formatWalletAmount } from '@/lib/wallet/format';

import { LiquidSkeleton } from '@/components/liquid/liquid-loading';

const cardClass =
  'glass-card min-w-0 rounded-[24px] border border-border bg-white/90 p-5 sm:p-6';

function formatDate(timestamp: number | null) {
  if (timestamp === null) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(timestamp) + ' UTC';
}

function frequencyUnit(frequency: 'daily' | 'weekly' | 'monthly') {
  if (frequency === 'daily') return 'day';
  if (frequency === 'weekly') return 'week';
  return 'month';
}

export default function PortfolioWorkspace() {
  const portfolio = useQuery(api.investments.positions.current, {});

  if (portfolio === undefined) {
    return (
      <section className='mx-auto max-w-[1240px] space-y-5'>
        <LiquidSkeleton className='h-14 w-80 max-w-full' />
        <LiquidSkeleton className='h-44 rounded-[28px]' />
        <LiquidSkeleton className='h-72 rounded-[28px]' />
      </section>
    );
  }

  if (portfolio === null) {
    return (
      <section className={cardClass}>
        <p className='text-sm font-semibold'>Portfolio unavailable</p>
        <p className='mt-2 text-xs leading-relaxed text-muted'>Your investment information could not be loaded for this account.</p>
      </section>
    );
  }

  const positions = portfolio.positions;
  const activePositions = positions.filter((position) => position.status === 'active');
  const activePrincipal = activePositions.reduce(
    (sum, position) => sum + BigInt(position.principalAtomic),
    BigInt(0),
  );
  const totalReturns = positions.reduce(
    (sum, position) => sum + BigInt(position.totalReturnsAtomic),
    BigInt(0),
  );
  const nextReturnAt = activePositions.reduce<number | null>(
    (earliest, position) =>
      earliest === null || position.nextReturnAt < earliest
        ? position.nextReturnAt
        : earliest,
    null,
  );

  const metrics = [
    {
      label: 'Active positions',
      value: String(activePositions.length),
      description: `${positions.length} total position${positions.length === 1 ? '' : 's'}`,
      icon: Layers3,
    },
    {
      label: 'Active principal',
      value: `$${formatWalletAmount(activePrincipal.toString(), 2)}`,
      description: 'USD_TEST committed to active positions',
      icon: ChartNoAxesCombined,
    },
    {
      label: 'Returns credited',
      value: `$${formatWalletAmount(totalReturns.toString(), 2)}`,
      description: 'Recorded return credits',
      icon: TrendingUp,
    },
    {
      label: 'Next scheduled return',
      value: formatDate(nextReturnAt),
      description: 'Based on your active positions',
      icon: CalendarClock,
    },
  ];

  return (
    <section className='netro-reveal mx-auto w-full max-w-[1240px] space-y-7 pb-12'>
      <header>
        <Link
          href='/dashboard'
          prefetch={false}
          className='inline-flex items-center gap-2 text-xs font-medium text-muted transition-colors hover:text-primary'>
          <ArrowLeft size={16} aria-hidden='true' />
          Back to dashboard
        </Link>
        <div className='mt-6 flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <Layers3 size={28} strokeWidth={1.6} aria-hidden='true' />
        </div>
        <p className='mt-5 text-xs font-medium text-primary'>Your investments</p>
        <h1 className='mt-2 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>My investment portfolio.</h1>
        <p className='mt-3 max-w-2xl text-sm leading-relaxed text-muted'>
          Monitor invested principal, recorded simulated returns, position terms and upcoming return periods.
        </p>
        <Link
          href='/invest'
          prefetch={false}
          className='mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-hover'>
          Browse investment opportunities
          <ArrowUpRight size={14} aria-hidden='true' />
        </Link>
      </header>

      <section className='rounded-[24px] border border-amber-200 bg-amber-50 p-4'>
        <p className='text-xs font-semibold text-amber-950'>USD_TEST development simulation</p>
        <p className='mt-1 text-[11px] leading-relaxed text-amber-900'>
          This portfolio reports simulated positions and return credits only. It does not represent ownership of company shares or real-world assets. At maturity, the final scheduled return and original principal are credited to your USD_TEST wallet.
        </p>
      </section>

      <section className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <article key={metric.label} className={cardClass}>
              <div className='flex size-11 items-center justify-center rounded-[15px] bg-primary-light text-primary'>
                <Icon size={21} strokeWidth={1.7} aria-hidden='true' />
              </div>
              <p className='mt-4 text-xs text-muted'>{metric.label}</p>
              <p className='mt-2 break-words text-2xl font-semibold leading-tight tracking-[-0.045em] tabular-nums'>{metric.value}</p>
              <p className='mt-2 text-[10px] leading-relaxed text-muted'>{metric.description}</p>
            </article>
          );
        })}
      </section>

      <section className='space-y-4'>
        <div className='flex flex-wrap items-end justify-between gap-3'>
          <div>
            <h2 className='text-xl font-semibold tracking-tight'>Investment positions</h2>
            <p className='mt-1 text-xs text-muted'>The terms captured when each position was opened.</p>
          </div>
          <span className='text-[10px] text-muted'>{positions.length} position{positions.length === 1 ? '' : 's'}</span>
        </div>

        {positions.length === 0 ? (
          <div className={cardClass}>
            <div className='flex size-12 items-center justify-center rounded-[16px] bg-primary-light text-primary'>
              <Layers3 size={24} aria-hidden='true' />
            </div>
            <h3 className='mt-4 text-sm font-semibold'>Your portfolio is empty</h3>
            <p className='mt-1 max-w-xl text-xs leading-relaxed text-muted'>
              When you invest in an active opportunity, the position, principal, return schedule and future credits will appear here.
            </p>
            <Link
              href='/invest'
              prefetch={false}
              className='mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-hover'>
              Explore investments
              <ArrowUpRight size={14} aria-hidden='true' />
            </Link>
          </div>
        ) : (
          <div className='space-y-3'>
            {positions.map((position) => (
              <article key={position.id} className={cardClass}>
                <div className='flex flex-wrap items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <p className='text-[10px] font-semibold uppercase tracking-[0.1em] text-primary'>{position.brand} · {position.category.replaceAll('_', ' ')}</p>
                    <h3 className='mt-1 text-base font-semibold'>{position.name}</h3>
                    <p className='mt-1 text-[10px] text-muted'>Started {formatDate(position.startedAt)}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${position.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-surface text-muted'}`}>
                    {position.status}
                  </span>
                </div>

                <div className='mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4'>
                  <div>
                    <p className='text-[10px] text-muted'>Principal</p>
                    <p className='mt-1 text-sm font-semibold tabular-nums'>${formatWalletAmount(position.principalAtomic, 2)}</p>
                  </div>
                  <div>
                    <p className='text-[10px] text-muted'>Return rate</p>
                    <p className='mt-1 text-sm font-semibold'>{(position.returnRateBps / 100).toFixed(2)}% / {frequencyUnit(position.frequency)}</p>
                  </div>
                  <div>
                    <p className='text-[10px] text-muted'>Returns credited</p>
                    <p className='mt-1 text-sm font-semibold tabular-nums'>${formatWalletAmount(position.totalReturnsAtomic, 2)}</p>
                  </div>
                  <div>
                    <p className='text-[10px] text-muted'>{position.status === 'active' ? 'Next return due' : 'Last return'}</p>
                    <p className='mt-1 text-xs font-semibold'>{formatDate(position.status === 'active' ? position.nextReturnAt : position.lastReturnAt)}</p>
                  </div>
                </div>

                <div className='mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[10px] text-muted'>
                  <span>{position.returnCount} of {position.returnPeriods} return periods credited</span>
                  <span>Maturity: {formatDate(position.maturityAt)}</span>
                </div>
                {position.principalReturnedAt !== null && (
                  <p className='mt-2 text-[11px] font-medium text-emerald-700'>
                    Original principal of ${formatWalletAmount(position.principalAtomic, 2)} returned to your wallet on {formatDate(position.principalReturnedAt)}.
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={`${cardClass} space-y-4`}>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div>
            <h2 className='text-xl font-semibold tracking-tight'>Return history</h2>
            <p className='mt-1 text-xs text-muted'>Each scheduled credit recorded against your positions.</p>
          </div>
          <div className='flex items-center gap-3'>
            <Link href='/activity' prefetch={false} className='text-[10px] font-semibold text-primary hover:text-primary-hover'>Full activity</Link>
            <div className='flex items-center gap-1.5 text-[10px] text-muted'>
              <Clock3 size={13} aria-hidden='true' />
              {portfolio.returns.length} recorded
            </div>
          </div>
        </div>

        {portfolio.returns.length === 0 ? (
          <div className='rounded-2xl bg-surface p-4'>
            <p className='text-xs font-medium'>No return credits yet</p>
            <p className='mt-1 text-[11px] leading-relaxed text-muted'>Your first return will appear after the selected daily, weekly or monthly period has elapsed and the scheduler processes it.</p>
          </div>
        ) : (
          <div className='divide-y divide-border'>
            {portfolio.returns.map((record) => {
              const position = positions.find((item) => item.id === record.investmentId);
              return (
                <div key={record.id} className='flex flex-wrap items-center justify-between gap-3 py-3'>
                  <div className='min-w-0'>
                    <p className='truncate text-xs font-semibold'>{position?.name ?? 'Investment return'}</p>
                    <p className='mt-1 text-[10px] text-muted'>
                      Period ended {formatDate(record.periodEndAt)} · {(record.returnRateBps / 100).toFixed(2)}% / {frequencyUnit(record.frequency)}
                    </p>
                  </div>
                  <p className='shrink-0 text-sm font-semibold tabular-nums text-emerald-700'>
                    +${formatWalletAmount(record.returnAmountAtomic, 2)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className='flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-border bg-white/80 p-4'>
        <p className='max-w-xl text-[11px] leading-relaxed text-muted'>Your credited simulated returns are reflected in your USD_TEST wallet balance.</p>
        <Link
          href='/wallet'
          prefetch={false}
          className='inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover'>
          Open wallet
          <ArrowUpRight size={14} aria-hidden='true' />
        </Link>
      </div>
    </section>
  );
}
