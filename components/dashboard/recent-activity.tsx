'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';

import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChartNoAxesCombined,
  FileCheck2,
  History,
  ShieldCheck,
  TrendingUp,
  UserRoundCheck,
  Wallet,
} from 'lucide-react';

import type { FunctionReturnType } from 'convex/server';

import { api } from '@/convex/_generated/api';
import { formatWalletAmount } from '@/lib/wallet/format';
import { LiquidEmpty } from '@/components/liquid/liquid-empty';
import { LiquidSkeleton } from '@/components/liquid/liquid-loading';

const categories = [
  { id: 'all', label: 'All activity', icon: History },
  { id: 'deposits', label: 'Deposits', icon: ArrowDownLeft },
  { id: 'withdrawals', label: 'Withdrawals', icon: ArrowUpRight },
  { id: 'investments', label: 'Investments', icon: ChartNoAxesCombined },
  { id: 'distributions', label: 'Distributions', icon: CalendarClock },
  { id: 'account', label: 'Account', icon: UserRoundCheck },
] as const;

type ActivityCategory = (typeof categories)[number]['id'];
type ActivityResponse = NonNullable<FunctionReturnType<typeof api.activity.list>>;
type ActivityItem = ActivityResponse['items'][number];

interface RecentActivityProps {
  variant?: 'dashboard' | 'page';
}

function formatActivityDate(timestamp: number) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  }).format(date) + ' UTC';
}

function statusLabel(status: string) {
  return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusClass(status: string) {
  if (['completed', 'succeeded', 'approved', 'verified'].includes(status)) {
    return 'bg-emerald-50 text-emerald-700';
  }
  if (['pending', 'under_review', 'submitted', 'processing', 'active', 'recorded', 'review_required'].includes(status)) {
    return 'bg-amber-50 text-amber-800';
  }
  if (['rejected', 'declined', 'failed'].includes(status)) {
    return 'bg-red-50 text-red-700';
  }
  return 'bg-surface text-muted';
}

function ActivityIcon({ category }: { category: ActivityItem['category'] }) {
  const Icon =
    category === 'deposits' ? Wallet :
    category === 'withdrawals' ? ArrowUpRight :
    category === 'investments' ? ChartNoAxesCombined :
    category === 'distributions' ? TrendingUp :
    category === 'verification' ? FileCheck2 :
    category === 'account' ? ShieldCheck :
    Activity;

  return (
    <div className='flex size-11 shrink-0 items-center justify-center rounded-[15px] bg-primary-light text-primary sm:size-12'>
      <Icon size={21} strokeWidth={1.7} aria-hidden='true' />
    </div>
  );
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const amount = item.amountAtomic === null
    ? null
    : `${item.direction === 'credit' ? '+' : item.direction === 'debit' ? '−' : ''}$${formatWalletAmount(item.amountAtomic, 2)}`;

  const content = (
    <article className='flex min-w-0 items-start gap-3 px-4 py-4 transition-colors sm:items-center sm:gap-4 sm:px-5'>
      <ActivityIcon category={item.category} />
      <div className='min-w-0 flex-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <h3 className='text-sm font-semibold'>{item.title}</h3>
          {item.simulated && (
            <span className='rounded-full bg-indigo-50 px-2 py-1 text-[9px] font-medium text-indigo-700'>Simulation</span>
          )}
        </div>
        <p className='mt-1 text-[11px] leading-relaxed text-muted'>{item.description}</p>
        <p className='mt-1.5 text-[10px] text-muted'>{formatActivityDate(item.timestamp)}</p>
        {item.reference && <p className='mt-1 max-w-full truncate text-[9px] text-muted'>Ref {item.reference}</p>}
      </div>
      <div className='flex shrink-0 flex-col items-end gap-2 text-right'>
        {amount !== null && (
          <p className={`text-sm font-semibold tabular-nums ${item.direction === 'credit' ? 'text-emerald-700' : 'text-foreground'}`}>
            {amount}
          </p>
        )}
        {item.secondaryAmountLabel && <p className='text-[10px] font-medium text-muted'>{item.secondaryAmountLabel}</p>}
        <span className={`rounded-full px-2.5 py-1.5 text-[9px] font-semibold capitalize ${statusClass(item.status)}`}>
          {statusLabel(item.status)}
        </span>
      </div>
    </article>
  );

  return item.href ? (
    <Link
      href={item.href}
      prefetch={false}
      className='block rounded-2xl outline-none transition-colors hover:bg-surface/70 focus-visible:ring-2 focus-visible:ring-primary'
    >
      {content}
    </Link>
  ) : content;
}

function ActivitySkeleton() {
  return (
    <div aria-busy='true' aria-label='Loading activity' className='glass-card space-y-4 rounded-[26px] border border-border p-5'>
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className='flex items-center gap-4'>
          <LiquidSkeleton className='size-11 shrink-0 rounded-[15px]' />
          <div className='flex-1 space-y-2'>
            <LiquidSkeleton className='h-4 w-40 max-w-full' />
            <LiquidSkeleton className='h-3 w-64 max-w-full' />
          </div>
          <LiquidSkeleton className='h-6 w-16 rounded-full' />
        </div>
      ))}
    </div>
  );
}

export default function RecentActivity({ variant = 'dashboard' }: RecentActivityProps) {
  const [category, setCategory] = useState<ActivityCategory>('all');
  const [limit, setLimit] = useState(30);
  const fullPage = variant === 'page';
  const response = useQuery(api.activity.list, {
    category,
    limit: fullPage ? limit : 6,
  });

  const selectedCategory = categories.find((item) => item.id === category);

  return (
    <section aria-labelledby='recent-activity-heading' className='netro-reveal min-w-0'>
      {fullPage && (
        <div className='mb-5 flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <Activity size={27} strokeWidth={1.7} aria-hidden='true' />
        </div>
      )}

      <div className='mb-5 flex items-center justify-between gap-3'>
        <div className='min-w-0'>
          {fullPage ? (
            <h1 id='recent-activity-heading' className='text-[36px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
              Your activity
            </h1>
          ) : (
            <h2 id='recent-activity-heading' className='text-[23px] font-semibold tracking-[-0.04em] sm:text-[26px]'>
              Recent activity
            </h2>
          )}
          <p className='mt-1 text-xs leading-relaxed text-muted sm:text-sm'>
            Deposits, withdrawals, investments, returns and account events.
          </p>
        </div>

        {!fullPage && (
          <Link href='/activity' prefetch={false} className='inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary-hover'>
            View all <ArrowUpRight size={14} aria-hidden='true' />
          </Link>
        )}
      </div>

      <div role='group' aria-label='Filter activity' className='mb-5 flex flex-wrap items-center gap-2'>
        {categories.map((item) => {
          const Icon = item.icon;
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type='button'
              aria-pressed={active}
              onClick={() => {
                setCategory(item.id);
                setLimit(30);
              }}
              className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-[11px] font-medium transition-all sm:px-4 sm:text-xs focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${active ? 'border-foreground bg-foreground text-white' : 'border-border bg-white/80 text-muted hover:border-indigo-200 hover:text-primary'}`}
            >
              <Icon size={14} strokeWidth={1.8} aria-hidden='true' className='hidden sm:block' />
              {item.label}
            </button>
          );
        })}
      </div>

      {response === undefined ? (
        <ActivitySkeleton />
      ) : response === null ? (
        <div className='glass-card rounded-[26px] border border-border px-5 py-10'>
          <LiquidEmpty type='activity' size='compact' title='Activity unavailable.' description='Your account activity could not be authorized.' />
        </div>
      ) : response.items.length === 0 ? (
        <div className={`glass-card rounded-[26px] border border-border bg-white/80 px-5 ${fullPage ? 'py-14 sm:py-20' : 'py-9 sm:py-12'}`}>
          <LiquidEmpty
            type='activity'
            size={fullPage ? 'default' : 'compact'}
            title={category === 'all' ? 'No activity yet.' : `No ${selectedCategory?.label.toLowerCase() ?? 'activity'} yet.`}
            description='When an account or financial event is recorded, it will appear here.'
          />
        </div>
      ) : (
        <>
          <div className='glass-card overflow-hidden rounded-[24px] border border-border bg-white/90'>
            {response.items.map((item, index) => (
              <div key={item.id} className={index === 0 ? '' : 'border-t border-border/70'}>
                <ActivityRow item={item} />
              </div>
            ))}
          </div>

          {fullPage && response.hasMore && limit < 100 && (
            <div className='mt-5 flex justify-center'>
              <button
                type='button'
                onClick={() => setLimit((current) => Math.min(100, current + 25))}
                className='min-h-10 rounded-full border border-border bg-white px-5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2'
              >
                Load older activity
              </button>
            </div>
          )}
          {fullPage && response.hasMore && limit >= 100 && (
            <p className='mt-4 text-center text-[10px] text-muted'>Showing the latest 100 records in this category.</p>
          )}
        </>
      )}
    </section>
  );
}
