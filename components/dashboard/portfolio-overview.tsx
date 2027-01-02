'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';

import {
  ArrowUpRight,
  CalendarClock,
  ChartNoAxesCombined,
  Layers3,
  TrendingUp,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import { formatWalletAmount } from '@/lib/wallet/format';

const cardClass =
  'glass-card min-w-0 rounded-[24px] border border-border bg-white/90 p-4 transition-colors hover:border-indigo-200 sm:p-5';

function formatDate(timestamp: number | null) {
  if (timestamp === null) return 'No upcoming return';
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(timestamp);
}

export default function PortfolioOverview() {
  const portfolio = useQuery(api.investments.positions.current, {});

  const positions = portfolio?.positions ?? [];
  const activePositions = positions.filter((position) => position.status === 'active');
  const activePrincipal = activePositions.reduce(
    (sum, position) => sum + BigInt(position.principalAtomic),
    BigInt(0),
  );
  const returnsCredited = positions.reduce(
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
      label: 'Active investments',
      value: portfolio === undefined ? '—' : String(activePositions.length),
      description: 'Current positions',
      icon: Layers3,
    },
    {
      label: 'Invested principal',
      value: portfolio === undefined ? '—' : \`$\${formatWalletAmount(activePrincipal.toString(), 2)}\`,
      description: 'Active USD_TEST principal',
      icon: ChartNoAxesCombined,
    },
    {
      label: 'Returns credited',
      value: portfolio === undefined ? '—' : \`$\${formatWalletAmount(returnsCredited.toString(), 2)}\`,
      description: 'Recorded simulated returns',
      icon: TrendingUp,
    },
    {
      label: 'Next return',
      value: portfolio === undefined ? '—' : formatDate(nextReturnAt),
      description: 'Next scheduled period',
      icon: CalendarClock,
    },
  ];

  return (
    <section aria-labelledby='portfolio-heading' className='netro-reveal min-w-0'>
      <div className='mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2'>
        <div className='min-w-0'>
          <h2 id='portfolio-heading' className='text-[23px] font-semibold tracking-[-0.04em] sm:text-[26px]'>
            Your portfolio
          </h2>
          <p className='mt-1 text-xs leading-relaxed text-muted'>
            Live positions and simulated investment performance.
          </p>
        </div>
        <Link
          href='/portfolio'
          prefetch={false}
          className='inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary transition-colors hover:text-primary-hover'>
          View portfolio
          <ArrowUpRight size={14} aria-hidden='true' />
        </Link>
      </div>

      <div className='grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-2'>
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <article key={metric.label} className={cardClass}>
              <div className='flex size-10 items-center justify-center rounded-[14px] bg-primary-light text-primary'>
                <Icon size={20} strokeWidth={1.7} aria-hidden='true' />
              </div>
              <p className='mt-4 text-xs font-medium leading-relaxed text-muted'>{metric.label}</p>
              <p className='mt-2 break-words text-xl font-semibold leading-tight tracking-[-0.04em] tabular-nums sm:text-2xl'>
                {metric.value}
              </p>
              <p className='mt-2 text-[10px] leading-relaxed text-muted'>{metric.description}</p>
            </article>
          );
        })}
      </div>

      <div className='mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-border bg-white/80 p-4'>
        <p className='max-w-lg text-[11px] leading-relaxed text-muted'>
          Portfolio figures reflect your USD_TEST simulation. Returns are credited only after a scheduled period is processed.
        </p>
        <Link
          href='/invest'
          prefetch={false}
          className='inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover'>
          Explore opportunities
          <ArrowUpRight size={14} aria-hidden='true' />
        </Link>
      </div>
    </section>
  );
}
