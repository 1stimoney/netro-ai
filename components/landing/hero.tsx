'use client';

import { Component, useRef, type ReactNode } from 'react';

import Link from 'next/link';
import dynamic from 'next/dynamic';

import { useInView, useReducedMotion } from 'motion/react';

import {
  ArrowUpRight,
  ArrowRight,
  BrainCircuit,
  Layers3,
  Sparkles,
  Wallet,
} from 'lucide-react';

/* ========================================
   HOLOGRAPHIC FALLBACK
======================================== */

function HologramFallback() {
  return (
    <div className='flex size-full items-center justify-center'>
      <svg
        viewBox='0 0 400 400'
        className='size-full'
        fill='none'
        aria-hidden='true'>
        {[65, 95, 120, 145, 170].map((radius, index) => (
          <circle
            key={radius}
            cx='200'
            cy='200'
            r={radius}
            stroke='#6366f1'
            strokeWidth={index % 2 === 0 ? 1.5 : 3}
            strokeDasharray={index % 2 === 0 ? '6 8' : '50 22'}
            opacity={0.65}
          />
        ))}

        <ellipse
          cx='200'
          cy='200'
          rx='130'
          ry='45'
          stroke='#0891b2'
          transform='rotate(-35 200 200)'
          opacity='0.6'
        />

        <circle cx='200' cy='200' r='20' fill='#6366f1' opacity='0.25' />
      </svg>
    </div>
  );
}

const HeroScene = dynamic(() => import('./hero-scene'), {
  ssr: false,
  loading: () => <HologramFallback />,
});

/* ========================================
   GRAPHICS ERROR BOUNDARY
======================================== */

class SceneBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <HologramFallback />;
    }

    return this.props.children;
  }
}

const highlights = [
  {
    icon: BrainCircuit,
    label: 'AI-focused investments',
  },
  {
    icon: Wallet,
    label: 'Digital asset funding',
  },
  {
    icon: Layers3,
    label: 'Structured investment plans',
  },
];

/* ========================================
   MAIN HERO SECTION
======================================== */

export default function Hero() {
  const visualRef = useRef<HTMLDivElement>(null);

  const isInView = useInView(visualRef, {
    amount: 0.15,
  });

  const reduceMotion = useReducedMotion();

  const animateScene = isInView && reduceMotion === false;

  return (
    <section
      aria-labelledby='hero-heading'
      className='
        relative isolate overflow-hidden
        bg-background px-6 pb-10 pt-32
        sm:px-8 sm:pt-40
        lg:px-12 lg:pt-44
      '>
      {/* AMBIENT LIGHTING */}

      <div
        aria-hidden='true'
        className='
          pointer-events-none absolute
          -right-40 top-0 -z-10
          size-[700px] rounded-full
          bg-primary/5 blur-[140px]
        '
      />

      <div
        className='
          mx-auto grid max-w-6xl
          items-center gap-8
          lg:grid-cols-[1fr_1.05fr]
          lg:gap-6
        '>
        {/* LEFT — HERO CONTENT */}

        <div className='relative z-10 text-center lg:text-left'>
          {/* INTRO BADGE */}

          <div
            style={{ animationDelay: '100ms' }}
            className='
              netro-reveal inline-flex items-center
              gap-2 rounded-full border border-border
              bg-white/80 px-3.5 py-2
              shadow-sm backdrop-blur-xl
            '>
            <Sparkles size={14} className='text-primary' />

            <span className='text-xs font-medium text-muted'>
              A new era of intelligent investing
            </span>
          </div>

          {/* ANIMATED HEADLINE */}

          <h1
            id='hero-heading'
            className='
              mt-7 text-balance
              text-[clamp(2.8rem,6vw,5.4rem)]
              font-semibold leading-[1.06]
              tracking-[-0.065em]
            '>
            <span
              className='netro-reveal block'
              style={{ animationDelay: '250ms' }}>
              The future is intelligent.
            </span>

            <span
              style={{ animationDelay: '400ms' }}
              className='
                netro-reveal block bg-linear-to-r
                from-indigo-600 via-primary
                to-blue-400 bg-clip-text
                pb-2 text-transparent
              '>
              Invest in it.
            </span>
          </h1>

          {/* ANIMATED DESCRIPTION */}

          <p
            style={{ animationDelay: '550ms' }}
            className='
              netro-reveal mx-auto mt-5
              max-w-[460px] text-base
              leading-[1.8] text-muted
              sm:text-lg lg:mx-0
            '>
            Explore investment opportunities in artificial intelligence and the
            technologies shaping tomorrow.
          </p>

          {/* ANIMATED BUTTONS */}

          <div
            style={{ animationDelay: '700ms' }}
            className='
              netro-reveal mt-8 flex flex-col
              gap-3 sm:flex-row
              sm:justify-center lg:justify-start
            '>
            <Link
              href='/register'
              prefetch={false}
              className='
                group inline-flex items-center
                justify-center gap-3 rounded-full
                bg-foreground px-7 py-4
                text-sm font-medium text-white
                shadow-[0_8px_25px_rgba(17,24,39,0.15)]
                transition-all duration-300
                hover:bg-primary
                motion-safe:hover:-translate-y-1
                active:scale-[0.98]
              '>
              Get started
              <ArrowUpRight
                size={17}
                className='
                  transition-transform
                  motion-safe:group-hover:translate-x-0.5
                  motion-safe:group-hover:-translate-y-0.5
                '
              />
            </Link>

            <a
              href='/#investments'
              className='
                group inline-flex items-center
                justify-center gap-3 rounded-full
                border border-border bg-white/80
                px-7 py-4 text-sm font-medium
                backdrop-blur-xl
                transition-colors hover:bg-surface
              '>
              Explore investments
              <ArrowRight
                size={16}
                className='
                  text-muted transition-transform
                  motion-safe:group-hover:translate-x-1
                '
              />
            </a>
          </div>

          <p
            style={{ animationDelay: '850ms' }}
            className='
              netro-reveal mt-5 text-xs
              leading-relaxed text-muted
            '>
            Investments involve risk, including possible loss of capital.
          </p>
        </div>

        {/* RIGHT — HOLOGRAPHIC INTELLIGENCE CORE */}

        <div
          ref={visualRef}
          style={{ animationDelay: '200ms' }}
          className='
            netro-visual-reveal relative mx-auto
            aspect-square w-full max-w-[620px]
            select-none
          '>
          {/* BLUEPRINT GRID */}

          <div
            aria-hidden='true'
            className='absolute inset-[5%] opacity-40'
            style={{
              backgroundImage: `
                linear-gradient(
                  rgba(99,102,241,0.08) 1px,
                  transparent 1px
                ),
                linear-gradient(
                  90deg,
                  rgba(99,102,241,0.08) 1px,
                  transparent 1px
                )
              `,
              backgroundSize: '32px 32px',
              maskImage: 'radial-gradient(circle, black, transparent 72%)',
            }}
          />

          {/* PULSATING ENERGY GLOW */}

          <div
            aria-hidden='true'
            className='
              netro-core-pulse absolute inset-[22%]
              rounded-full bg-indigo-200/60
              blur-[70px]
            '
            style={{
              animationPlayState: animateScene ? 'running' : 'paused',
            }}
          />

          {/* TOP LEFT HUD */}

          <div
            aria-hidden='true'
            className='
              absolute left-1 top-[7%] z-10
              sm:left-4
            '>
            <div className='mb-2 flex items-center gap-2'>
              <span className='size-1.5 rounded-full bg-primary' />

              <span className='font-mono text-[10px] font-medium tracking-widest text-primary'>
                NETRO / AI
              </span>
            </div>

            <p className='font-mono text-[8px] tracking-widest text-muted'>
              INTELLIGENCE CORE
            </p>

            <div className='mt-3 h-px w-16 bg-indigo-200' />
          </div>

          {/* TOP RIGHT HUD */}

          <div
            aria-hidden='true'
            className='
              absolute right-1 top-[9%] z-10
              text-right sm:right-4
            '>
            <p className='font-mono text-[9px] tracking-widest text-primary'>
              FIG. 01
            </p>

            <p className='mt-1 font-mono text-[8px] tracking-wider text-muted'>
              NEURAL STRUCTURE
            </p>
          </div>

          {/* WEBGL CANVAS */}

          <div
            aria-hidden='true'
            className='
              pointer-events-none absolute inset-0
            '>
            <SceneBoundary>
              <HeroScene
                animate={animateScene}
                fallback={<HologramFallback />}
              />
            </SceneBoundary>
          </div>

          {/* BOTTOM LEFT HUD */}

          <div
            aria-hidden='true'
            className='
              absolute bottom-[9%] left-1 z-10
              sm:left-4
            '>
            <div className='flex h-6 items-end gap-[3px]'>
              {[8, 17, 12, 24, 15, 20, 10, 16].map((height, index) => (
                <span
                  key={index}
                  className='w-[3px] rounded-full bg-primary/40'
                  style={{ height }}
                />
              ))}
            </div>

            <p className='mt-2 font-mono text-[8px] tracking-widest text-muted'>
              VISUALIZATION
            </p>
          </div>

          {/* BOTTOM RIGHT HUD */}

          <div
            aria-hidden='true'
            className='
              absolute bottom-[10%] right-1 z-10
              text-right sm:right-4
            '>
            <div className='mb-2 ml-auto h-px w-16 bg-indigo-200' />

            <p className='font-mono text-[9px] tracking-widest text-primary'>
              AI CORE / 01
            </p>

            <p className='mt-1 font-mono text-[8px] tracking-wider text-muted'>
              INTELLIGENCE IN MOTION
            </p>
          </div>

          {/* VISUAL CAPTION */}

          <div className='absolute inset-x-0 bottom-0 text-center'>
            <span className='font-mono text-[8px] uppercase tracking-[0.2em] text-muted/70'>
              Netro AI — Conceptual neural visualization
            </span>
          </div>
        </div>
      </div>

      {/* PLATFORM HIGHLIGHTS */}

      <div
        style={{ animationDelay: '1000ms' }}
        className='
          netro-reveal mx-auto mt-10 grid
          max-w-6xl grid-cols-1 gap-5
          border-t border-border/70 py-8
          sm:grid-cols-3 sm:gap-4 lg:mt-16
        '>
        {highlights.map(({ icon: Icon, label }) => (
          <div
            key={label}
            className='
              flex items-center justify-center
              gap-3 text-sm font-medium text-muted
            '>
            <Icon size={19} strokeWidth={1.6} className='text-primary' />

            {label}
          </div>
        ))}
      </div>
    </section>
  );
}
