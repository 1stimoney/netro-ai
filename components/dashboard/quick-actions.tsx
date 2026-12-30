'use client';

import Link from 'next/link';

import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartNoAxesCombined,
  History,
  LockKeyhole,
} from 'lucide-react';

/* ========================================
   NETRO AI — FINANCIAL QUICK ACTIONS
======================================== */

const actions = [
  {
    label: 'Deposit',
    description: 'Unavailable',
    icon: ArrowDownLeft,
    href: null,
  },
  {
    label: 'Withdraw',
    description: 'Unavailable',
    icon: ArrowUpRight,
    href: null,
  },
  {
    label: 'Invest',
    description: 'Explore plans',
    icon: ChartNoAxesCombined,
    href: '/invest',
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
      {/* SECTION HEADER */}

      <div className='mb-4'>
        <h2
          id='quick-actions-heading'
          className='
            text-[23px] font-semibold
            tracking-[-0.04em]
            sm:text-[26px]
          '>
          Quick actions
        </h2>

        <p className='mt-1 text-xs text-muted'>
          Manage your financial activity.
        </p>
      </div>

      {/* RESPONSIVE ACTION GRID */}

      <div
        className='
          grid grid-cols-2 gap-3
          min-[480px]:grid-cols-4
          xl:grid-cols-2
        '>
        {actions.map((action) => {
          const Icon = action.icon;
          const available = action.href !== null;

          const content = (
            <>
              <div
                className={`
                  relative flex size-12
                  shrink-0 items-center
                  justify-center
                  rounded-[18px]
                  transition-all duration-200
                  motion-reduce:transition-none

                  ${
                    available
                      ? `
                        bg-primary-light text-primary
                        group-hover:bg-primary
                        group-hover:text-white
                        motion-safe:group-active:scale-90
                      `
                      : 'bg-gray-100 text-gray-400'
                  }
                `}>
                <Icon size={24} strokeWidth={1.7} aria-hidden='true' />

                {!available && (
                  <span
                    className='
                      absolute -bottom-1 -right-1
                      flex size-[18px]
                      items-center justify-center
                      rounded-full border-2
                      border-white bg-gray-200
                      text-gray-500
                    '>
                    <LockKeyhole size={9} strokeWidth={2} aria-hidden='true' />
                  </span>
                )}
              </div>

              <div className='min-w-0'>
                <p
                  className={`
                    text-xs font-semibold
                    sm:text-sm

                    ${available ? 'text-foreground' : 'text-muted'}
                  `}>
                  {action.label}
                </p>

                <p
                  className='
                    mt-1 text-[11px]
                    leading-relaxed text-muted
                  '>
                  {action.description}
                </p>
              </div>
            </>
          );

          if (action.href !== null) {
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
                {content}
              </Link>
            );
          }

          return (
            <button
              key={action.label}
              type='button'
              disabled
              aria-describedby='quick-actions-notice'
              className={`
                ${baseClassName}
                cursor-not-allowed
                bg-surface/70
              `}>
              {content}
            </button>
          );
        })}
      </div>

      {/* SERVICE AVAILABILITY */}

      <p
        id='quick-actions-notice'
        className='
          mt-4 flex items-start gap-2
          text-[11px] leading-relaxed
          text-muted
        '>
        <LockKeyhole
          size={13}
          strokeWidth={1.7}
          aria-hidden='true'
          className='mt-0.5 shrink-0'
        />
        Deposit and withdrawal services are not enabled yet.
      </p>
    </section>
  );
}
