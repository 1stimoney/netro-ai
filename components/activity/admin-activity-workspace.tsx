'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartNoAxesCombined,
  FileCheck2,
  History,
  TrendingUp,
  UserRoundCheck,
} from 'lucide-react';
import type { FunctionReturnType } from 'convex/server';

import { api } from '@/convex/_generated/api';
import { formatWalletAmount } from '@/lib/wallet/format';
import { LiquidSkeleton } from '@/components/liquid/liquid-loading';
import { LiquidEmpty } from '@/components/liquid/liquid-empty';

const categories = [
  { id: 'all', label: 'All activity', icon: History },
  { id: 'deposits', label: 'Deposits', icon: ArrowDownLeft },
  { id: 'withdrawals', label: 'Withdrawals', icon: ArrowUpRight },
  { id: 'investments', label: 'Investments', icon: ChartNoAxesCombined },
  { id: 'distributions', label: 'Distributions', icon: TrendingUp },
  { id: 'verification', label: 'Verification', icon: FileCheck2 },
  { id: 'account', label: 'Account', icon: UserRoundCheck },
] as const;

type Category = (typeof categories)[number]['id'];
type AdminActivityResponse = NonNullable<FunctionReturnType<typeof api.activity.adminList>>;
type Item = AdminActivityResponse['items'][number];

function dateLabel(timestamp: number) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(timestamp) + ' UTC';
}

function statusClass(status: string) {
  if (['completed', 'succeeded', 'approved', 'verified'].includes(status)) return 'bg-emerald-50 text-emerald-700';
  if (['pending', 'under_review', 'submitted', 'processing', 'active', 'recorded', 'review_required'].includes(status)) return 'bg-amber-50 text-amber-800';
  if (['rejected', 'declined', 'failed'].includes(status)) return 'bg-red-50 text-red-700';
  return 'bg-surface text-muted';
}

function AdminActivityRow({ item }: { item: Item }) {
  const amount = item.amountAtomic === null
    ? null
    : `${item.direction === 'credit' ? '+' : item.direction === 'debit' ? '−' : ''}$${formatWalletAmount(item.amountAtomic, 2)}`;

  return (
    <article className='grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5'>
      <div className='min-w-0'>
        <div className='flex flex-wrap items-center gap-2'>
          <h2 className='text-sm font-semibold'>{item.title}</h2>
          {item.simulated && <span className='rounded-full bg-indigo-50 px-2 py-1 text-[9px] font-medium text-indigo-700'>Simulation</span>}
        </div>
        <p className='mt-1 text-xs text-muted'>{item.investor?.name ?? 'Account unavailable'} · {item.investor?.email ?? 'No email'}</p>
        <p className='mt-1 text-[11px] leading-relaxed text-muted'>{item.description}</p>
        {item.actor && <p className='mt-1 text-[10px] text-muted'>Action recorded by {item.actor}</p>}
        <p className='mt-1.5 text-[10px] text-muted'>{dateLabel(item.timestamp)}</p>
        {item.reference && <p className='mt-1 max-w-full truncate text-[9px] text-muted'>Ref {item.reference}</p>}
      </div>
      <div className='flex items-center justify-between gap-3 sm:flex-col sm:items-end'>
        {amount !== null && <p className={`text-sm font-semibold tabular-nums ${item.direction === 'credit' ? 'text-emerald-700' : 'text-foreground'}`}>{amount}</p>}
        {item.secondaryAmountLabel && <p className='text-[10px] font-medium text-muted'>{item.secondaryAmountLabel}</p>}
        <span className={`rounded-full px-2.5 py-1.5 text-[9px] font-semibold capitalize ${statusClass(item.status)}`}>{item.status.replaceAll('_', ' ')}</span>
        {item.href && <Link href={item.href} prefetch={false} className='text-[10px] font-semibold text-primary hover:text-primary-hover'>Open record</Link>}
      </div>
    </article>
  );
}

export default function AdminActivityWorkspace() {
  const [category, setCategory] = useState<Category>('all');
  const [limit, setLimit] = useState(30);
  const response = useQuery(api.activity.adminList, { category, limit });

  return (
    <section className='space-y-6 pb-12'>
      <header>
        <div className='flex size-12 items-center justify-center rounded-[17px] bg-primary-light text-primary'>
          <History size={24} aria-hidden='true' />
        </div>
        <p className='mt-4 text-xs font-medium text-primary'>Operations and audit trail</p>
        <h1 className='mt-2 text-3xl font-semibold tracking-tight sm:text-4xl'>Platform activity.</h1>
        <p className='mt-2 max-w-2xl text-sm leading-relaxed text-muted'>A consolidated record of deposit, withdrawal, investment, return and identity-verification events.</p>
      </header>

      <div role='group' aria-label='Filter platform activity' className='flex flex-wrap gap-2'>
        {categories.map((item) => {
          const Icon = item.icon;
          const active = category === item.id;
          return (
            <button key={item.id} type='button' aria-pressed={active} onClick={() => { setCategory(item.id); setLimit(30); }} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${active ? 'border-foreground bg-foreground text-white' : 'border-border bg-white text-muted hover:text-primary'}`}>
              <Icon size={14} aria-hidden='true' /> {item.label}
            </button>
          );
        })}
      </div>

      {response === undefined ? (
        <div className='glass-card space-y-4 rounded-[24px] border border-border p-5'>
          {Array.from({ length: 4 }).map((_, index) => <LiquidSkeleton key={index} className='h-16' />)}
        </div>
      ) : response === null ? (
        <div className='glass-card rounded-[24px] border border-border p-8'>
          <LiquidEmpty type='activity' title='Activity unavailable.' description='Administrator access could not be authorized.' />
        </div>
      ) : response.items.length === 0 ? (
        <div className='glass-card rounded-[24px] border border-border p-8'>
          <LiquidEmpty type='activity' title='No matching activity.' description='Records will appear when the corresponding platform events are recorded.' />
        </div>
      ) : (
        <>
          <div className='glass-card overflow-hidden rounded-[24px] border border-border bg-white/90'>
            <div className='flex items-center justify-between border-b border-border px-4 py-3 sm:px-5'>
              <p className='text-xs font-semibold'>Latest platform events</p>
              <p className='text-[10px] text-muted'>{response.items.length} shown</p>
            </div>
            {response.items.map((item, index) => (
              <div key={item.id} className={index === 0 ? '' : 'border-t border-border/70'}>
                <AdminActivityRow item={item} />
              </div>
            ))}
          </div>
          {response.hasMore && limit < 100 && (
            <div className='flex justify-center'>
              <button type='button' onClick={() => setLimit((current) => Math.min(100, current + 25))} className='min-h-10 rounded-full border border-border bg-white px-5 py-2 text-xs font-semibold hover:bg-surface'>
                Load older activity
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
