import Link from 'next/link';

import {
  Layers3,
  ChartPie,
  TrendingUp,
  CalendarClock,
  ArrowUpRight,
  Info,
} from 'lucide-react';

/* ========================================
   NETRO AI — PORTFOLIO METRICS
======================================== */

const portfolioMetrics = [
  {
    label: 'Active investments',
    description: 'Current positions',
    icon: Layers3,
  },
  {
    label: 'Invested capital',
    description: 'Capital allocation',
    icon: ChartPie,
  },
  {
    label: 'Realized returns',
    description: 'Recorded gains or losses',
    icon: TrendingUp,
  },
  {
    label: 'Upcoming distributions',
    description: 'Scheduled payments',
    icon: CalendarClock,
  },
] as const;

/* ========================================
   NETRO AI — PORTFOLIO OVERVIEW
======================================== */

export default function PortfolioOverview() {
  return (
    <section
      aria-labelledby='portfolio-heading'
      className='netro-reveal min-w-0'>
      {/* SECTION HEADER */}

      <div
        className='
          mb-4 flex flex-wrap
          items-center justify-between
          gap-x-3 gap-y-2
        '>
        <div className='min-w-0'>
          <h2
            id='portfolio-heading'
            className='
              text-[23px] font-semibold
              tracking-[-0.04em]
              sm:text-[26px]
            '>
            Your portfolio
          </h2>

          <p
            className='
              mt-1 text-xs
              leading-relaxed text-muted
            '>
            Manage and monitor your investments.
          </p>
        </div>

        <Link
          href='/invest'
          prefetch={false}
          className='
            inline-flex shrink-0
            items-center gap-1
            text-xs font-medium text-primary
            transition-colors
            hover:text-primary-hover
          '>
          View investments
          <ArrowUpRight size={14} aria-hidden='true' />
        </Link>
      </div>

      {/* RESPONSIVE PORTFOLIO GRID */}

      <div
        className='
          grid grid-cols-2 gap-3
          sm:grid-cols-4
          xl:grid-cols-2
        '>
        {portfolioMetrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <article
              key={metric.label}
              className='
                glass-card group relative
                isolate min-w-0 overflow-hidden
                rounded-[24px] border
                border-border bg-white/90
                p-4 transition-colors
                hover:border-indigo-200
                sm:p-5
                motion-reduce:transition-none
              '>
              {/* AMBIENT LIGHT */}

              <div
                aria-hidden='true'
                className='
                  pointer-events-none absolute
                  -right-12 -top-12 -z-10
                  size-32 rounded-full
                  bg-indigo-100/60
                  opacity-0 blur-2xl
                  transition-opacity
                  group-hover:opacity-100
                  motion-reduce:transition-none
                '
              />

              {/* METRIC ICON */}

              <div
                className='
                  flex size-10
                  items-center justify-center
                  rounded-[14px]
                  bg-primary-light text-primary
                '>
                <Icon size={21} strokeWidth={1.7} aria-hidden='true' />
              </div>

              {/* METRIC LABEL */}

              <h3
                className='
                  mt-4 text-xs font-medium
                  leading-relaxed text-muted
                '>
                {metric.label}
              </h3>

              {/* UNAVAILABLE VALUE */}

              <p
                className='
                  mt-2 text-[30px]
                  font-semibold leading-none
                  tracking-[-0.05em]
                  tabular-nums
                  sm:text-[34px]
                '>
                <span aria-hidden='true'>—</span>

                <span className='sr-only'>Unavailable</span>
              </p>

              <p
                className='
                  mt-3 text-[11px]
                  leading-relaxed text-muted
                '>
                {metric.description}
              </p>
            </article>
          );
        })}
      </div>

      {/* COMPACT AVAILABILITY PANEL */}

      <div
        className='
          mt-4 flex items-start gap-3
          rounded-[20px] border
          border-border bg-white/80
          p-4
        '>
        <div
          className='
            flex size-9 shrink-0
            items-center justify-center
            rounded-xl bg-primary-light
            text-primary
          '>
          <Info size={18} strokeWidth={1.7} aria-hidden='true' />
        </div>

        <div className='min-w-0'>
          <p className='text-xs font-semibold'>
            Portfolio services unavailable
          </p>

          <p
            className='
              mt-1 text-[11px]
              leading-relaxed text-muted
            '>
            Your investment positions and recorded performance will appear here
            when investment services are enabled.
          </p>
        </div>
      </div>
    </section>
  );
}
