'use client';

import Link from 'next/link';

import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartNoAxesCombined,
  BriefcaseBusiness,
  History,
} from 'lucide-react';

/* ========================================
   NETRO AI — FINANCIAL QUICK ACTIONS
======================================== */

const actions = [
  {
    label: 'Deposit',
    description: 'Add funds to your wallet',
    icon: ArrowDownLeft,
    href: '/wallet/deposit',
  },
  {
    label: 'Withdraw',
    description: 'Request a crypto payout',
    icon: ArrowUpRight,
    href: '/withdrawals',
  },
  {
    label: 'Invest',
    description: 'Explore plans',
    icon: ChartNoAxesCombined,
    href: '/invest',
  },
  {
    label: 'Portfolio',
    description: 'Track positions and returns',
    icon: BriefcaseBusiness,
    href: '/portfolio',
  },
  {
    label: 'History',
    description: 'View activity',
    icon: History,
    href: '/activity',
  },
] as const;

const baseClassName = `
  group relative flex min-w-0
  flex-col items-center justify-center
  gap-3 rounded-[24px]
  border border-border
  px-3 py-5 text-center
  outline-none transition-all duration-200
  sm:py-6
  motion-reduce:transition-none
`;

/* ========================================
   QUICK ACTIONS COMPONENT
======================================== */

export default function QuickActions() {
  return (
    <section
      aria-labelledby='quick-actions-heading'
      className='netro-reveal min-w-0'>
      <div className='mb-4'>
        <h2
          id='quick-actions-heading'
          className='text-[23px] font-semibold tracking-[-0.04em] sm:text-[26px]'>
          Quick actions
        </h2>

        <p className='mt-1 text-xs text-muted'>
          Manage your financial activity.
        </p>
      </div>

      <div className='grid grid-cols-2 gap-3 min-[480px]:grid-cols-3 xl:grid-cols-2'>
        {actions.map((action) => {
          const Icon = action.icon;

          return (
            <Link
              key={action.label}
              href={action.href}
              prefetch={false}
              className={`
                ${baseClassName}
                bg-white/90
                hover:border-indigo-200
                hover:bg-white
                hover:shadow-sm
                motion-safe:hover:-translate-y-0.5
                motion-safe:active:scale-[0.97]
                focus-visible:ring-2
                focus-visible:ring-primary
                focus-visible:ring-offset-2
              `}>
              <div className='relative flex size-12 shrink-0 items-center justify-center rounded-[18px] bg-primary-light text-primary transition-all duration-200 group-hover:bg-primary group-hover:text-white motion-safe:group-active:scale-90 motion-reduce:transition-none'>
                <Icon size={24} strokeWidth={1.7} aria-hidden='true' />
              </div>

              <div className='min-w-0'>
                <p className='text-xs font-semibold text-foreground sm:text-sm'>
                  {action.label}
                </p>

                <p className='mt-1 text-[11px] leading-relaxed text-muted'>
                  {action.description}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
