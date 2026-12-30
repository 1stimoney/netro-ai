'use client';

import type { ReactNode } from 'react';

import { motion, useReducedMotion } from 'motion/react';

import {
  Server,
  BrainCircuit,
  Workflow,
  ArrowUpRight,
  Layers3,
  Sparkles,
  Clock3,
  Wallet,
  TrendingUp,
  Info,
} from 'lucide-react';

/* ========================================
   INVESTMENT PLAN TYPES
======================================== */

export interface InvestmentPlan {
  id: string;
  name: string;
  description: string;
  minimumCents: number;
  maximumCents: number | null;
  durationDays: number;
  returnTerms: string;
}

interface InvestmentsProps {
  plans?: readonly InvestmentPlan[];
}

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

function formatCurrency(cents: number) {
  return currencyFormatter.format(cents / 100);
}

/* ========================================
   INVESTMENT FOCUS AREAS
======================================== */

const categories = [
  {
    icon: Server,
    title: 'AI Infrastructure',
    description:
      'Exploring the computing power, data centers and infrastructure that support artificial intelligence.',
    tags: ['Computing', 'Data centers', 'Cloud'],
    glow: 'bg-blue-200/40',
    iconColor: 'text-blue-600',
    iconBackground: 'bg-blue-50',
  },
  {
    icon: BrainCircuit,
    title: 'Artificial Intelligence',
    description:
      'Exploring machine learning, intelligent systems and the development of emerging AI technologies.',
    tags: ['Machine learning', 'AI models'],
    glow: 'bg-indigo-200/40',
    iconColor: 'text-indigo-600',
    iconBackground: 'bg-indigo-50',
  },
  {
    icon: Workflow,
    title: 'Intelligent Automation',
    description:
      'Exploring AI-powered software, robotics and technologies transforming how businesses operate.',
    tags: ['Robotics', 'Automation', 'Software'],
    glow: 'bg-violet-200/40',
    iconColor: 'text-violet-600',
    iconBackground: 'bg-violet-50',
  },
];

/* ========================================
   SCROLL REVEAL
======================================== */

function Reveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={
        reduceMotion
          ? false
          : {
              opacity: 0,
              y: 32,
              filter: 'blur(5px)',
            }
      }
      whileInView={{
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
      }}
      viewport={{
        once: true,
        amount: 0.1,
      }}
      transition={{
        duration: reduceMotion ? 0 : 0.85,
        delay: reduceMotion ? 0 : delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}>
      {children}
    </motion.div>
  );
}

/* ========================================
   DIMENSIONAL CATEGORY VISUAL
======================================== */

function CategoryVisual({
  category,
}: {
  category: (typeof categories)[number];
}) {
  const Icon = category.icon;

  return (
    <div
      aria-hidden='true'
      className='
        relative flex h-44 items-center
        justify-center overflow-hidden
        [perspective:800px]
      '>
      {/* Ambient glow */}

      <div
        className={`
          absolute size-32 rounded-full
          blur-[45px] ${category.glow}
        `}
      />

      {/* Holographic orbital lines */}

      {[100, 135, 165].map((size) => (
        <div
          key={size}
          className='
            absolute rounded-full
            border border-indigo-200/50
          '
          style={{
            width: size,
            height: size,
            transform: 'rotateX(55deg)',
          }}
        />
      ))}

      {/* Dimensional icon platform */}

      <div
        className='
          relative flex size-23 items-center
          justify-center rounded-[28px]
          border border-white bg-white/80
          shadow-[0_12px_30px_rgba(99,102,241,0.12)]
          backdrop-blur-xl
          transition-transform duration-700
          [transform:rotateX(12deg)_rotateY(-15deg)]
          motion-safe:group-hover:[transform:rotateX(0deg)_rotateY(0deg)_translateY(-8px)]
        '>
        <div
          className={`
            flex size-17 items-center justify-center
            rounded-[21px]
            ${category.iconBackground}
            ${category.iconColor}
          `}>
          <Icon size={34} strokeWidth={1.4} />
        </div>
      </div>

      {/* Floating particles */}

      <span className='absolute left-[22%] top-[30%] size-1.5 rounded-full bg-primary/50' />
      <span className='absolute right-[20%] top-[24%] size-2 rounded-full bg-indigo-300/70' />
      <span className='absolute bottom-[22%] right-[28%] size-1 rounded-full bg-primary/60' />
    </div>
  );
}

/* ========================================
   INVESTMENT CATEGORY CARD
======================================== */

function CategoryCard({ category }: { category: (typeof categories)[number] }) {
  const Icon = category.icon;

  return (
    <article
      className='
        group relative flex h-full flex-col
        overflow-hidden rounded-[30px]
        border border-border/80
        bg-linear-to-b from-white to-surface/50
        p-6 sm:p-7
        shadow-[0_4px_25px_rgba(17,24,39,0.025)]
        transition-all duration-500
        hover:border-primary/25
        hover:shadow-[0_20px_50px_rgba(99,102,241,0.08)]
        motion-safe:hover:-translate-y-1.5
      '>
      {/* Icon-aligned heading */}

      <div className='flex items-center gap-3'>
        <div
          className={`
            flex size-11 shrink-0 items-center
            justify-center rounded-2xl
            ${category.iconBackground}
            ${category.iconColor}
          `}>
          <Icon size={21} strokeWidth={1.7} />
        </div>

        <h3 className='text-base font-semibold tracking-tight'>
          {category.title}
        </h3>
      </div>

      <CategoryVisual category={category} />

      <p className='text-sm leading-[1.85] text-muted'>
        {category.description}
      </p>

      <div className='mt-auto flex flex-wrap gap-2 pt-6'>
        {category.tags.map((tag) => (
          <span
            key={tag}
            className='
              rounded-full border border-border/70
              bg-white/80 px-3 py-1.5
              text-[10px] font-medium text-muted
            '>
            {tag}
          </span>
        ))}
      </div>
    </article>
  );
}

/* ========================================
   DYNAMIC INVESTMENT PLAN CARD
======================================== */

function PlanCard({ plan }: { plan: InvestmentPlan }) {
  return (
    <article
      className='
        group flex h-full flex-col
        rounded-[30px] border border-border
        bg-white p-6 sm:p-7
        shadow-[0_8px_30px_rgba(17,24,39,0.035)]
        transition-all duration-500
        hover:border-primary/30
        motion-safe:hover:-translate-y-1
      '>
      <div className='flex items-center gap-3'>
        <div
          className='
            flex size-12 shrink-0 items-center
            justify-center rounded-2xl
            bg-primary-light text-primary
          '>
          <Layers3 size={23} strokeWidth={1.6} />
        </div>

        <h3 className='text-lg font-semibold tracking-tight'>{plan.name}</h3>
      </div>

      <p className='mt-4 text-sm leading-relaxed text-muted'>
        {plan.description}
      </p>

      {/* Investment range */}

      <div
        className='
          mt-6 rounded-[22px]
          border border-border/60
          bg-surface/70 p-5
        '>
        <p className='flex items-center gap-2 text-xs text-muted'>
          <Wallet size={15} />
          Minimum investment
        </p>

        <p className='mt-2 text-3xl font-semibold tracking-tight tabular-nums'>
          {formatCurrency(plan.minimumCents)}
        </p>

        {plan.maximumCents !== null && (
          <p className='mt-1 text-xs text-muted'>
            Maximum: {formatCurrency(plan.maximumCents)}
          </p>
        )}
      </div>

      {/* Plan terms */}

      <div className='mt-6 space-y-4'>
        <div className='flex items-center justify-between gap-3'>
          <span className='flex items-center gap-2 text-sm text-muted'>
            <Clock3 size={16} />
            Duration
          </span>

          <span className='text-sm font-medium'>{plan.durationDays} days</span>
        </div>

        <div className='flex items-start justify-between gap-4'>
          <span className='flex shrink-0 items-center gap-2 text-sm text-muted'>
            <TrendingUp size={16} />
            Return terms
          </span>

          <span className='text-right text-sm font-medium'>
            {plan.returnTerms}
          </span>
        </div>
      </div>

      <div className='mt-auto pt-6'>
        <div className='flex items-start gap-2 border-t border-border pt-4'>
          <Info size={15} className='mt-0.5 shrink-0 text-muted' />

          <p className='text-xs leading-relaxed text-muted'>
            Review the applicable investment terms and risks before
            participating.
          </p>
        </div>
      </div>
    </article>
  );
}

/* ========================================
   EMPTY INVESTMENT STATE
======================================== */

function EmptyPlans() {
  return (
    <div
      className='
        relative isolate overflow-hidden
        rounded-[32px] border border-dashed
        border-indigo-200/80
        bg-linear-to-b from-white to-indigo-50/40
        px-6 py-14 text-center
      '>
      <div
        aria-hidden='true'
        className='
          absolute left-1/2 top-0 -z-10
          size-48 -translate-x-1/2
          rounded-full bg-indigo-200/30
          blur-[70px]
        '
      />

      <div
        className='
          mx-auto flex size-18 items-center
          justify-center rounded-[24px]
          border border-white bg-white
          text-primary
          shadow-[0_10px_35px_rgba(99,102,241,0.12)]
        '>
        <Layers3 size={30} strokeWidth={1.5} />
      </div>

      <h3 className='mt-6 text-2xl font-semibold tracking-tight'>
        New opportunities ahead.
      </h3>

      <p className='mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted'>
        No investment plans are currently listed. Available opportunities and
        their terms will appear here when published.
      </p>
    </div>
  );
}

/* ========================================
   MAIN INVESTMENTS SECTION
======================================== */

export default function Investments({ plans = [] }: InvestmentsProps) {
  return (
    <section
      id='investments'
      aria-labelledby='investments-heading'
      className='
        relative overflow-hidden
        bg-background px-6 py-24
        sm:px-8 sm:py-32
        lg:px-12 lg:py-36
      '>
      <div className='mx-auto max-w-6xl'>
        {/* Section introduction */}

        <div className='mx-auto max-w-3xl text-center'>
          <Reveal>
            <div
              className='
                inline-flex items-center gap-2
                rounded-full border border-border
                bg-white/80 px-4 py-2
                backdrop-blur-xl
              '>
              <Sparkles size={14} className='text-primary' />

              <span
                className='
                  text-[10px] font-medium uppercase
                  tracking-[0.18em] text-primary
                '>
                Investment opportunities
              </span>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <h2
              id='investments-heading'
              className='
                mt-7 text-balance
                text-[clamp(2.5rem,5vw,4.5rem)]
                font-semibold leading-[1.08]
                tracking-[-0.06em]
              '>
              Invest in
              <span
                className='
                  block bg-linear-to-r
                  from-indigo-600 to-blue-400
                  bg-clip-text pb-2 text-transparent
                '>
                what&apos;s next.
              </span>
            </h2>
          </Reveal>

          <Reveal delay={0.2}>
            <p className='mx-auto mt-5 max-w-xl text-base leading-[1.85] text-muted sm:text-lg'>
              Explore the emerging technologies and intelligent systems shaping
              the next chapter of innovation.
            </p>
          </Reveal>
        </div>

        {/* Investment focus categories */}

        <div
          className='
            mt-14 grid grid-cols-1 gap-4
            sm:mt-20 sm:gap-5
            lg:grid-cols-3
          '>
          {categories.map((category, index) => (
            <Reveal key={category.title} delay={index * 0.1}>
              <CategoryCard category={category} />
            </Reveal>
          ))}
        </div>

        <p className='mt-5 text-center text-xs leading-relaxed text-muted'>
          These categories illustrate potential areas of investment focus, not
          current portfolio holdings.
        </p>

        {/* Available investment plans */}

        <div className='mt-20 border-t border-border pt-12 sm:mt-28'>
          <Reveal>
            <div className='flex items-center gap-3'>
              <div
                className='
                  flex size-12 shrink-0 items-center
                  justify-center rounded-2xl
                  bg-primary-light text-primary
                '>
                <Layers3 size={23} strokeWidth={1.6} />
              </div>

              <div className='flex-1'>
                <h3 className='text-2xl font-semibold tracking-tight sm:text-3xl'>
                  Investment plans
                </h3>

                <p className='mt-1 text-sm text-muted'>
                  Explore published opportunities.
                </p>
              </div>

              <ArrowUpRight
                aria-hidden='true'
                size={22}
                className='text-primary'
              />
            </div>
          </Reveal>

          <div className='mt-8'>
            {plans.length === 0 ? (
              <Reveal delay={0.1}>
                <EmptyPlans />
              </Reveal>
            ) : (
              <div className='grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'>
                {plans.map((plan, index) => (
                  <Reveal key={plan.id} delay={Math.min(index * 0.08, 0.3)}>
                    <PlanCard plan={plan} />
                  </Reveal>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Investment risk disclosure */}

        <Reveal>
          <p className='mx-auto mt-10 max-w-xl text-center text-xs leading-relaxed text-muted'>
            All investments involve risk, including possible loss of invested
            capital. Returns are subject to the applicable investment terms and
            underlying performance.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
