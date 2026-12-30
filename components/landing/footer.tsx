'use client';

import { useRef } from 'react';
import Link from 'next/link';

import { motion, useInView, useReducedMotion } from 'motion/react';

import { ArrowUp, ArrowUpRight, Sparkles, ShieldCheck } from 'lucide-react';

/* ========================================
   FOOTER NAVIGATION
======================================== */

const exploreLinks = [
  { label: 'Home', href: '#home' },
  { label: 'About us', href: '#about' },
  { label: 'Investments', href: '#investments' },
  { label: 'How it works', href: '#how-it-works' },
];

const companyLinks = [
  { label: 'FAQ', href: '#faq' },
  { label: 'Contact', href: '/contact' },
  { label: 'Log in', href: '/login' },
  { label: 'Get started', href: '/register' },
];

const legalLinks = ['Privacy policy', 'Terms of service', 'Risk disclosure'];

/* ========================================
   HOLOGRAPHIC ORBITAL GRAPHIC
======================================== */

function OrbitalGraphic() {
  const ref = useRef<HTMLDivElement>(null);

  const isInView = useInView(ref, {
    amount: 0.1,
  });

  const reduceMotion = useReducedMotion();

  const isAnimating = isInView && !reduceMotion;

  return (
    <div
      ref={ref}
      aria-hidden='true'
      className='
        pointer-events-none absolute
        -right-28 -top-12
        size-[380px] opacity-30
        sm:size-[500px]
        lg:-right-10 lg:-top-20
        lg:size-[560px] lg:opacity-80
      '>
      {/* Energy glow */}

      <div
        className='
          absolute inset-[18%]
          rounded-full bg-indigo-300/30
          blur-[75px]
        '
      />

      <svg viewBox='0 0 400 400' fill='none' className='relative size-full'>
        {/* Outer orbital rings */}

        {[90, 115, 140, 165, 185].map((radius, index) => (
          <circle
            key={radius}
            cx='200'
            cy='200'
            r={radius}
            stroke='#818cf8'
            strokeWidth={0.8}
            opacity={0.3 + index * 0.05}
            strokeDasharray={index % 2 === 0 ? '4 8' : undefined}
          />
        ))}

        {/* Rotating segmented ring */}

        <g
          className='origin-center motion-safe:animate-spin'
          style={{
            transformBox: 'view-box',
            animationDuration: '32s',
            animationPlayState: isAnimating ? 'running' : 'paused',
          }}>
          <circle
            cx='200'
            cy='200'
            r='150'
            stroke='#6366f1'
            strokeWidth='3'
            strokeDasharray='65 35 15 30'
            opacity='0.55'
          />

          <circle cx='200' cy='50' r='5' fill='#6366f1' />
        </g>

        {/* Counter-rotating inner ring */}

        <g
          className='origin-center motion-safe:animate-spin'
          style={{
            transformBox: 'view-box',
            animationDuration: '24s',
            animationDirection: 'reverse',
            animationPlayState: isAnimating ? 'running' : 'paused',
          }}>
          <circle
            cx='200'
            cy='200'
            r='105'
            stroke='#4263eb'
            strokeWidth='2'
            strokeDasharray='25 18'
            opacity='0.6'
          />

          <circle cx='305' cy='200' r='4' fill='#4263eb' />
        </g>

        {/* Radial calibration markers */}

        {Array.from({ length: 72 }, (_, i) => {
          const angle = (i / 72) * Math.PI * 2;

          const inner = 174;
          const outer = i % 6 === 0 ? 183 : 178;

          return (
            <line
              key={i}
              x1={200 + Math.cos(angle) * inner}
              y1={200 + Math.sin(angle) * inner}
              x2={200 + Math.cos(angle) * outer}
              y2={200 + Math.sin(angle) * outer}
              stroke='#6366f1'
              strokeWidth={0.9}
              opacity={i % 6 === 0 ? 0.7 : 0.3}
            />
          );
        })}

        {/* Central intelligence core */}

        <circle
          cx='200'
          cy='200'
          r='65'
          fill='#eef2ff'
          fillOpacity='0.65'
          stroke='#a5b4fc'
        />

        <circle
          cx='200'
          cy='200'
          r='48'
          stroke='#818cf8'
          strokeDasharray='3 5'
        />

        <path
          d='M180 226V174L220 226V174'
          stroke='#6366f1'
          strokeWidth='6'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </svg>
    </div>
  );
}

/* ========================================
   CLOSING CALL TO ACTION
======================================== */

function ClosingCTA() {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: reduceMotion ? 0 : 0.9,
        ease: [0.22, 1, 0.36, 1],
      }}
      className='
        relative isolate overflow-hidden
        rounded-[32px] border border-indigo-100
        bg-linear-to-br from-white
        via-indigo-50/70 to-indigo-100/80
        px-7 py-12
        sm:rounded-[40px] sm:px-12 sm:py-16
        lg:px-16 lg:py-20
      '>
      <OrbitalGraphic />

      <div className='relative z-10 max-w-xl'>
        {/* Section badge */}

        <div
          className='
            inline-flex items-center gap-2
            rounded-full border border-white
            bg-white/80 px-4 py-2
            backdrop-blur-xl
          '>
          <Sparkles size={14} className='text-primary' />

          <span className='text-[10px] font-medium uppercase tracking-[0.18em] text-primary'>
            The next chapter
          </span>
        </div>

        {/* Animated headline */}

        <motion.h2
          initial={reduceMotion ? false : { opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{
            duration: reduceMotion ? 0 : 0.85,
            delay: reduceMotion ? 0 : 0.15,
          }}
          className='
            mt-7 text-balance
            text-[clamp(2.5rem,5vw,4.2rem)]
            font-semibold leading-[1.08]
            tracking-[-0.065em]
          '>
          Tomorrow starts
          <span
            className='
              block bg-linear-to-r
              from-indigo-600 to-blue-500
              bg-clip-text pb-2 text-transparent
            '>
            with intelligence.
          </span>
        </motion.h2>

        <p
          className='
            mt-5 max-w-md text-base
            leading-[1.85] text-muted
          '>
          Discover a new perspective on investing in artificial intelligence and
          the technologies shaping our future.
        </p>

        <Link
          href='/register'
          prefetch={false}
          className='
            group mt-8 inline-flex items-center
            justify-center gap-3
            rounded-full bg-foreground
            px-7 py-4 text-sm font-medium
            text-white
            shadow-[0_8px_25px_rgba(17,24,39,0.12)]
            transition-all duration-300
            hover:bg-primary-hover
            motion-safe:hover:-translate-y-1
            active:scale-[0.98]
          '>
          Get started
          <ArrowUpRight
            size={18}
            className='
              transition-transform
              motion-safe:group-hover:translate-x-0.5
              motion-safe:group-hover:-translate-y-0.5
            '
          />
        </Link>
      </div>
    </motion.div>
  );
}

/* ========================================
   MAIN FOOTER
======================================== */

export default function Footer() {
  const reduceMotion = useReducedMotion();

  return (
    <footer
      id='footer'
      className='
        relative overflow-hidden
        border-t border-border/60
        bg-surface px-6 pb-8 pt-16
        sm:px-8 sm:pt-24 lg:px-12
      '>
      <div className='mx-auto max-w-6xl'>
        <ClosingCTA />

        {/* FOOTER INFORMATION */}

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{
            duration: reduceMotion ? 0 : 0.85,
            ease: [0.22, 1, 0.36, 1],
          }}
          className='
            mt-16 grid grid-cols-2 gap-x-8
            gap-y-10 sm:mt-24
            md:grid-cols-3
            lg:grid-cols-[1.6fr_1fr_1fr_1fr]
          '>
          {/* BRAND INFORMATION */}

          <div className='col-span-2 md:col-span-3 lg:col-span-1'>
            <a
              href='#home'
              aria-label='Netro AI homepage'
              className='inline-flex items-center gap-2.5'>
              <div
                className='
                  relative flex size-11
                  items-center justify-center
                  overflow-hidden rounded-[15px]
                  bg-foreground
                  shadow-[0_4px_15px_rgba(17,24,39,0.15)]
                '>
                <div
                  className='
                    absolute inset-x-0 top-0 h-1/2
                    bg-linear-to-b
                    from-white/20 to-transparent
                  '
                />

                <svg
                  viewBox='0 0 40 40'
                  fill='none'
                  aria-hidden='true'
                  className='relative size-8'>
                  <path
                    d='M10 29V11L30 29V11'
                    stroke='white'
                    strokeWidth='3.8'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </svg>
              </div>

              <span className='text-[26px] font-semibold tracking-[-0.065em]'>
                netro
                <span className='text-primary'>ai.</span>
              </span>
            </a>

            <p
              className='
                mt-5 max-w-[260px]
                text-sm leading-[1.85] text-muted
              '>
              Investing in the intelligence of tomorrow. Connecting technology
              with investment opportunities.
            </p>

            <div
              className='
                mt-5 inline-flex items-center gap-2
                rounded-full border border-border
                bg-white/70 px-3 py-2
              '>
              <span className='size-1.5 rounded-full bg-primary' />

              <span className='text-[10px] font-medium text-muted'>
                Intelligence in motion
              </span>
            </div>
          </div>

          {/* EXPLORE LINKS */}

          <nav aria-label='Explore Netro AI'>
            <h3 className='text-sm font-semibold'>Explore</h3>

            <ul className='mt-5 space-y-3.5'>
              {exploreLinks.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className='
                      group inline-flex items-center
                      gap-1.5 text-sm text-muted
                      transition-colors hover:text-primary
                    '>
                    {item.label}

                    <ArrowUpRight
                      size={12}
                      className='
                        opacity-0 transition-opacity
                        group-hover:opacity-100
                      '
                    />
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* COMPANY LINKS */}

          <nav aria-label='Company navigation'>
            <h3 className='text-sm font-semibold'>Company</h3>

            <ul className='mt-5 space-y-3.5'>
              {companyLinks.map((item) => (
                <li key={item.label}>
                  {item.href.startsWith('#') ? (
                    <a
                      href={item.href}
                      className='text-sm text-muted transition-colors hover:text-primary'>
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      href={item.href}
                      prefetch={false}
                      className='text-sm text-muted transition-colors hover:text-primary'>
                      {item.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          {/* LEGAL INFORMATION */}

          <div>
            <h3 className='text-sm font-semibold'>Legal</h3>

            <ul className='mt-5 space-y-3.5'>
              {legalLinks.map((label) => (
                <li key={label} className='text-sm text-muted'>
                  {label}
                </li>
              ))}
            </ul>

            <p className='mt-4 text-[11px] text-muted'>
              Policies pending publication.
            </p>
          </div>
        </motion.div>

        {/* OVERSIZED WORDMARK */}

        <div
          aria-hidden='true'
          className='
            relative mt-12 select-none
            overflow-hidden text-center
            sm:mt-16
          '>
          <span
            className='
              block bg-linear-to-b
              from-indigo-300/60 to-indigo-100/10
              bg-clip-text
              text-[clamp(4rem,19vw,15rem)]
              font-semibold leading-[0.95]
              tracking-[-0.085em]
              text-transparent
            '>
            netroai.
          </span>
        </div>

        {/* COPYRIGHT AND BACK TO TOP */}

        <div
          className='
            flex items-center justify-between
            gap-4 border-t border-border/80
            pt-6
          '>
          <p className='text-xs text-muted'>
            © {new Date().getUTCFullYear()} Netro AI. All rights reserved.
          </p>

          <a
            href='#home'
            aria-label='Back to top'
            className='
              group inline-flex shrink-0
              items-center gap-2
              rounded-full border border-border
              bg-white/80 p-3
              text-muted backdrop-blur-xl
              transition-all duration-300
              hover:border-primary/30
              hover:text-primary
              sm:px-4
            '>
            <span className='hidden text-xs font-medium sm:inline'>
              Back to top
            </span>

            <ArrowUp
              size={17}
              className='
                transition-transform
                motion-safe:group-hover:-translate-y-0.5
              '
            />
          </a>
        </div>

        {/* RISK DISCLOSURE */}

        <div className='mt-6 flex items-start gap-2.5'>
          <ShieldCheck size={16} className='mt-0.5 shrink-0 text-muted' />

          <p className='max-w-4xl text-[11px] leading-[1.85] text-muted'>
            All investments involve risk, including possible loss of capital.
            Cryptocurrency transactions may carry additional risks. Information
            presented on this website does not constitute a guarantee of
            investment performance. Review all applicable terms and risk
            disclosures before participating.
          </p>
        </div>
      </div>
    </footer>
  );
}
