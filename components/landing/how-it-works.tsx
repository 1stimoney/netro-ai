'use client';

import Link from 'next/link';

import { motion, useReducedMotion } from 'motion/react';

import {
  UserRoundPlus,
  ScanFace,
  Wallet,
  ChartNoAxesCombined,
  ArrowUpRight,
  CircleCheck,
  Route,
} from 'lucide-react';

/* ========================================
   INVESTMENT JOURNEY DATA
======================================== */

const steps = [
  {
    icon: UserRoundPlus,
    title: 'Create your account',
    description:
      'Get started with your email address and verify your account using a secure verification code.',
    feature: 'Passwordless authentication',
  },
  {
    icon: ScanFace,
    title: 'Verify your identity',
    description:
      'Submit a valid government-issued identification document and a selfie for identity verification.',
    feature: 'Identity verification',
  },
  {
    icon: Wallet,
    title: 'Fund your wallet',
    description:
      'Deposit cryptocurrency into your Netro wallet using a supported blockchain network.',
    feature: 'Digital asset funding',
  },
  {
    icon: ChartNoAxesCombined,
    title: 'Start investing',
    description:
      'Explore published investment plans, review their terms and manage your investment portfolio.',
    feature: 'Portfolio management',
  },
];

/* ========================================
   INDIVIDUAL JOURNEY STEP
======================================== */

function JourneyStep({
  step,
  index,
}: {
  step: (typeof steps)[number];
  index: number;
}) {
  const Icon = step.icon;
  const reduceMotion = useReducedMotion();

  const isLast = index === steps.length - 1;

  return (
    <li
      className='
        relative grid
        grid-cols-[40px_minmax(0,1fr)]
        gap-3 sm:gap-5
        lg:flex lg:flex-col lg:gap-6
      '>
      {/* ANIMATED CONNECTING LINE */}

      {!isLast && (
        <motion.span
          aria-hidden='true'
          initial={reduceMotion ? false : { scale: 0 }}
          whileInView={{ scale: 1 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{
            duration: reduceMotion ? 0 : 0.9,
            delay: reduceMotion ? 0 : index * 0.15,
            ease: [0.22, 1, 0.36, 1],
          }}
          className='
            pointer-events-none absolute
            left-5 top-5 z-0
            h-[calc(100%+1.25rem)] w-px
            origin-top-left
            bg-linear-to-b
            from-indigo-400 to-indigo-200
            lg:left-1/2 lg:h-px
            lg:w-[calc(100%+1.25rem)]
            lg:bg-linear-to-r
          '
        />
      )}

      {/* TIMELINE NODE */}

      <motion.div
        aria-hidden='true'
        initial={reduceMotion ? false : { opacity: 0, scale: 0.6 }}
        whileInView={{
          opacity: 1,
          scale: 1,
        }}
        viewport={{ once: true }}
        transition={{
          type: 'spring',
          stiffness: 180,
          damping: 18,
          delay: reduceMotion ? 0 : index * 0.15,
          ...(reduceMotion ? { duration: 0 } : {}),
        }}
        className='
          relative z-10 flex size-10
          shrink-0 items-center justify-center
          rounded-full border border-indigo-200
          bg-white text-primary
          shadow-[0_0_0_5px_#eef2ff]
          lg:mx-auto
        '>
        <span className='text-sm font-semibold tabular-nums'>{index + 1}</span>
      </motion.div>

      {/* LIQUID GLASS STEP CARD */}

      <motion.article
        initial={
          reduceMotion
            ? false
            : {
                opacity: 0,
                y: 28,
                filter: 'blur(4px)',
              }
        }
        whileInView={{
          opacity: 1,
          y: 0,
          filter: 'blur(0px)',
        }}
        viewport={{
          once: true,
          amount: 0.15,
        }}
        transition={{
          duration: reduceMotion ? 0 : 0.8,
          delay: reduceMotion ? 0 : index * 0.12,
          ease: [0.22, 1, 0.36, 1],
        }}
        className='
          group relative z-10 flex min-w-0
          flex-1 flex-col overflow-hidden
          rounded-[26px] border border-white
          bg-white/85 p-5
          shadow-[0_6px_30px_rgba(17,24,39,0.04)]
          backdrop-blur-xl
          sm:rounded-[30px] sm:p-6
        '>
        {/* AMBIENT CARD GLOW */}

        <div
          aria-hidden='true'
          className='
            pointer-events-none absolute
            -right-12 -top-12 size-32
            rounded-full bg-primary/10
            opacity-0 blur-[40px]
            transition-opacity duration-500
            group-hover:opacity-100
          '
        />

        {/* ICON-ALIGNED HEADING */}

        <div className='relative flex items-center gap-3'>
          <div
            className='
              flex size-12 shrink-0
              items-center justify-center
              rounded-[17px]
              border border-indigo-100
              bg-linear-to-br
              from-white to-indigo-100
              text-primary
              shadow-[0_5px_14px_rgba(99,102,241,0.1)]
              transition-transform duration-500
              motion-safe:group-hover:rotate-[-8deg]
              motion-safe:group-hover:-translate-y-1
            '>
            <Icon size={23} strokeWidth={1.7} />
          </div>

          <h3
            className='
              text-base font-semibold
              leading-tight tracking-tight
              sm:text-lg
            '>
            {step.title}
          </h3>
        </div>

        {/* STEP DESCRIPTION */}

        <p
          className='
            relative mt-5 text-sm
            leading-[1.85] text-muted
          '>
          {step.description}
        </p>

        {/* FEATURE LABEL */}

        <div className='relative mt-auto pt-6'>
          <div className='flex items-center gap-2 border-t border-border/70 pt-4'>
            <CircleCheck
              size={15}
              strokeWidth={1.7}
              className='shrink-0 text-primary'
            />

            <span className='text-[11px] font-medium leading-relaxed text-primary-hover'>
              {step.feature}
            </span>
          </div>
        </div>
      </motion.article>
    </li>
  );
}

/* ========================================
   MAIN HOW IT WORKS SECTION
======================================== */

export default function HowItWorks() {
  const reduceMotion = useReducedMotion();

  const revealTransition = {
    duration: reduceMotion ? 0 : 0.85,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  return (
    <section
      id='how-it-works'
      aria-labelledby='how-it-works-heading'
      className='
        relative isolate overflow-hidden
        bg-surface px-6 py-24
        sm:px-8 sm:py-32
        lg:px-12 lg:py-36
      '>
      {/* BACKGROUND ATMOSPHERE */}

      <div
        aria-hidden='true'
        className='
          pointer-events-none absolute
          left-1/2 top-0 -z-10
          size-[500px] -translate-x-1/2
          rounded-full bg-indigo-200/20
          blur-[130px]
        '
      />

      <div className='mx-auto max-w-6xl'>
        {/* SECTION INTRODUCTION */}

        <div className='mx-auto max-w-3xl text-center'>
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={revealTransition}>
            <div
              className='
                inline-flex items-center gap-2
                rounded-full border border-border
                bg-white/80 px-4 py-2
                backdrop-blur-xl
              '>
              <Route size={14} className='text-primary' />

              <span
                className='
                  text-[10px] font-medium uppercase
                  tracking-[0.18em] text-primary
                '>
                Your investment journey
              </span>
            </div>
          </motion.div>

          {/* ANIMATED HEADLINE */}

          <motion.h2
            id='how-it-works-heading'
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    y: 30,
                    filter: 'blur(6px)',
                  }
            }
            whileInView={{
              opacity: 1,
              y: 0,
              filter: 'blur(0px)',
            }}
            viewport={{ once: true }}
            transition={{
              ...revealTransition,
              delay: reduceMotion ? 0 : 0.1,
            }}
            className='
              mt-7 text-balance
              text-[clamp(2.5rem,5vw,4.5rem)]
              font-semibold leading-[1.08]
              tracking-[-0.06em]
            '>
            Your future
            <span
              className='
                block bg-linear-to-r
                from-indigo-600 to-blue-400
                bg-clip-text pb-2 text-transparent
              '>
              starts here.
            </span>
          </motion.h2>

          {/* ANIMATED DESCRIPTION */}

          <motion.p
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{
              ...revealTransition,
              delay: reduceMotion ? 0 : 0.2,
            }}
            className='
              mx-auto mt-5 max-w-xl
              text-base leading-[1.85]
              text-muted sm:text-lg
            '>
            From creating your account to managing your investments, experience
            a more connected approach to investing.
          </motion.p>
        </div>

        {/* INTERCONNECTED INVESTMENT JOURNEY */}

        <ol
          className='
            relative mt-14 grid grid-cols-1
            gap-5 sm:mt-20
            lg:grid-cols-4
          '>
          {steps.map((step, index) => (
            <JourneyStep key={step.title} step={step} index={index} />
          ))}
        </ol>

        {/* CALL TO ACTION */}

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={revealTransition}
          className='mt-14 text-center sm:mt-20'>
          <Link
            href='/register'
            prefetch={false}
            className='
              group inline-flex items-center
              justify-center gap-3
              rounded-full bg-foreground
              px-8 py-4 text-sm
              font-medium text-white
              shadow-[0_8px_25px_rgba(17,24,39,0.15)]
              transition-all duration-300
              hover:bg-primary-hover
              motion-safe:hover:-translate-y-1
              active:scale-[0.98]
            '>
            Begin your journey
            <ArrowUpRight
              size={18}
              className='
                transition-transform
                motion-safe:group-hover:translate-x-0.5
                motion-safe:group-hover:-translate-y-0.5
              '
            />
          </Link>

          <p className='mx-auto mt-5 max-w-md text-xs leading-relaxed text-muted'>
            Identity verification is required before accessing financial
            services. Investments involve risk, including possible loss of
            capital.
          </p>
        </motion.div>
      </div>
    </section>
  );
}
