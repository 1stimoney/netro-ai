'use client';

import { useState } from 'react';
import Link from 'next/link';

import { useQuery } from 'convex/react';

import {
  ArrowUpRight,
  ArrowDownLeft,
  Activity,
  History,
  UserRoundCheck,
  ChartNoAxesCombined,
  CalendarClock,
  Info,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidEmpty } from '@/components/liquid/liquid-empty';

import { LiquidSkeleton } from '@/components/liquid/liquid-loading';

/* ========================================
   NETRO AI — ACTIVITY CATEGORIES
======================================== */

const categories = [
  {
    id: 'all',
    label: 'All activity',
    icon: History,
  },
  {
    id: 'deposits',
    label: 'Deposits',
    icon: ArrowDownLeft,
  },
  {
    id: 'withdrawals',
    label: 'Withdrawals',
    icon: ArrowUpRight,
  },
  {
    id: 'investments',
    label: 'Investments',
    icon: ChartNoAxesCombined,
  },
  {
    id: 'distributions',
    label: 'Distributions',
    icon: CalendarClock,
  },
  {
    id: 'account',
    label: 'Account',
    icon: UserRoundCheck,
  },
] as const;

type ActivityCategory = (typeof categories)[number]['id'];

interface RecentActivityProps {
  variant?: 'dashboard' | 'page';
}

/* ========================================
   ACTIVITY DATE FORMATTING
======================================== */

function formatActivityDate(timestamp: number) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return (
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'UTC',
    }).format(date) + ' UTC'
  );
}

/* ========================================
   ACCOUNT CREATION ACTIVITY
======================================== */

function AccountCreatedActivity({ createdAt }: { createdAt: number }) {
  return (
    <article
      className='
        flex items-start gap-3
        px-4 py-5 sm:items-center
        sm:gap-4 sm:px-6
      '>
      {/* ACTIVITY ICON */}

      <div
        className='
          flex size-12 shrink-0
          items-center justify-center
          rounded-[17px]
          bg-primary-light text-primary
          sm:size-14
        '>
        <UserRoundCheck size={23} strokeWidth={1.7} aria-hidden='true' />
      </div>

      {/* ACTIVITY INFORMATION */}

      <div className='min-w-0 flex-1'>
        <h3 className='text-sm font-semibold'>Account created</h3>

        <p
          className='
            mt-1 text-xs
            leading-relaxed text-muted
          '>
          Netro AI registration
        </p>

        <p
          className='
            mt-1.5 text-[10px]
            leading-relaxed text-muted
            sm:text-[11px]
          '>
          {formatActivityDate(createdAt)}
        </p>
      </div>

      {/* ACTIVITY STATUS */}

      <div className='shrink-0 text-right'>
        <span
          className='
            inline-flex items-center
            gap-1.5 rounded-full
            bg-emerald-50 px-2.5 py-1.5
            text-[10px] font-medium
            text-emerald-700 sm:text-xs
          '>
          <span
            aria-hidden='true'
            className='
              size-1.5 rounded-full
              bg-emerald-500
            '
          />
          Completed
        </span>
      </div>
    </article>
  );
}

/* ========================================
   ACTIVITY LOADING STATE
======================================== */

function ActivitySkeleton() {
  return (
    <div
      aria-busy='true'
      aria-label='Loading activity'
      className='
        glass-card space-y-4
        rounded-[26px] border
        border-border p-5
      '>
      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className='flex items-center gap-4'>
          <LiquidSkeleton className='size-12 shrink-0 rounded-[17px]' />

          <div className='flex-1 space-y-2'>
            <LiquidSkeleton className='h-4 w-32 max-w-full' />
            <LiquidSkeleton className='h-3 w-24 max-w-full' />
          </div>

          <LiquidSkeleton className='h-6 w-16 rounded-full' />
        </div>
      ))}
    </div>
  );
}

/* ========================================
   RECENT ACTIVITY COMPONENT
======================================== */

export default function RecentActivity({
  variant = 'dashboard',
}: RecentActivityProps) {
  const [category, setCategory] = useState<ActivityCategory>('all');

  const investor = useQuery(api.auth.identity.current, {});

  const fullPage = variant === 'page';

  const Heading = fullPage ? 'h1' : 'h2';

  const selectedCategory = categories.find((item) => item.id === category);

  const showAccountActivity = category === 'all' || category === 'account';

  return (
    <section aria-labelledby='recent-activity-heading' className='netro-reveal'>
      {/* ==================================
          SECTION HEADER
      ================================== */}

      {fullPage && (
        <div
          className='
            mb-5 flex size-14
            items-center justify-center
            rounded-[20px]
            bg-primary-light text-primary
          '>
          <Activity size={27} strokeWidth={1.7} aria-hidden='true' />
        </div>
      )}

      <div
        className='
          mb-5 flex items-center
          justify-between gap-3
        '>
        <div className='min-w-0'>
          <Heading
            id='recent-activity-heading'
            className={
              fullPage
                ? `
                  text-[36px] font-semibold
                  leading-tight tracking-[-0.055em]
                  sm:text-[44px]
                `
                : `
                  text-[23px] font-semibold
                  tracking-[-0.04em]
                  sm:text-[26px]
                `
            }>
            {fullPage ? 'Your activity' : 'Recent activity'}
          </Heading>

          <p
            className='
              mt-1 text-xs
              leading-relaxed text-muted
              sm:text-sm
            '>
            Your account and financial activity in one place.
          </p>
        </div>

        {!fullPage && (
          <Link
            href='/activity'
            prefetch={false}
            className='
              inline-flex shrink-0
              items-center gap-1
              text-xs font-medium
              text-primary transition-colors
              hover:text-primary-hover
            '>
            View all
            <ArrowUpRight size={14} aria-hidden='true' />
          </Link>
        )}
      </div>

      {/* ==================================
          ACTIVITY CATEGORY FILTERS
      ================================== */}

      <div
        role='group'
        aria-label='Filter activity'
        className='
          mb-5 flex flex-wrap
          items-center gap-2
        '>
        {categories.map((item) => {
          const Icon = item.icon;

          const active = category === item.id;

          return (
            <button
              key={item.id}
              type='button'
              aria-pressed={active}
              onClick={() => setCategory(item.id)}
              className={`
                inline-flex min-h-10
                shrink-0 items-center
                justify-center gap-1.5
                rounded-full border
                px-3.5 py-2
                text-[11px] font-medium
                transition-all duration-200
                sm:px-4 sm:text-xs
                motion-reduce:transition-none
                focus-visible:ring-2
                focus-visible:ring-primary
                focus-visible:ring-offset-2

                ${
                  active
                    ? `
                      border-foreground
                      bg-foreground text-white
                    `
                    : `
                      border-border
                      bg-white/80 text-muted
                      hover:border-indigo-200
                      hover:text-primary
                    `
                }
              `}>
              <Icon
                size={14}
                strokeWidth={1.8}
                aria-hidden='true'
                className='hidden sm:block'
              />

              {item.label}
            </button>
          );
        })}
      </div>

      {/* ==================================
          ACTIVITY CONTENT
      ================================== */}

      {investor === undefined ? (
        <ActivitySkeleton />
      ) : investor === null ? (
        <div
          className='
            glass-card rounded-[26px]
            border border-border
            px-5 py-10
          '>
          <LiquidEmpty
            type='activity'
            size='compact'
            title='Activity unavailable.'
            description='Your account information could not be authorized.'
          />
        </div>
      ) : showAccountActivity ? (
        <>
          {/* REAL ACCOUNT ACTIVITY */}

          <div
            className='
              glass-card overflow-hidden
              rounded-[24px] border
              border-border bg-white/80
            '>
            <div
              className='
                flex items-center gap-2
                border-b border-border/70
                px-4 py-3 sm:px-6
              '>
              <History size={15} className='text-primary' aria-hidden='true' />

              <h2 className='text-xs font-medium'>Account records</h2>
            </div>

            <AccountCreatedActivity createdAt={investor.createdAt} />
          </div>

          {/* ACTIVITY AVAILABILITY NOTICE */}

          <div
            className='
              mt-4 flex items-start gap-2
              rounded-[16px] border
              border-border/70
              bg-surface/70
              px-3.5 py-3
            '>
            <Info
              size={15}
              strokeWidth={1.7}
              aria-hidden='true'
              className='
                mt-0.5 shrink-0 text-muted
              '
            />

            <p
              className='
                text-[11px] leading-relaxed
                text-muted
              '>
              {category === 'all'
                ? 'Financial transaction history is not available yet.'
                : 'Additional account activity recording is not available yet.'}
            </p>
          </div>
        </>
      ) : (
        /* FINANCIAL ACTIVITY UNAVAILABLE */

        <div
          className={`
            glass-card relative
            isolate overflow-hidden
            rounded-[28px] border
            border-border bg-white/80
            px-5

            ${fullPage ? 'py-14 sm:py-20' : 'py-9 sm:py-12'}
          `}>
          <div
            aria-hidden='true'
            className='
              pointer-events-none absolute
              left-1/2 top-0 -z-10
              size-56 -translate-x-1/2
              rounded-full bg-indigo-100/40
              blur-[80px]
            '
          />

          <LiquidEmpty
            type='activity'
            size={fullPage ? 'default' : 'compact'}
            title={`${selectedCategory?.label ?? 'Activity'} unavailable.`}
            description='Records will appear here when the corresponding financial service is enabled.'
          />
        </div>
      )}
    </section>
  );
}
