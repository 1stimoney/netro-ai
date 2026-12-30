import type { ReactNode } from 'react';

import Link from 'next/link';

import { ArrowLeft, Fingerprint, ShieldCheck } from 'lucide-react';

import { LiquidCore } from '@/components/liquid/liquid-loading';

interface AuthShellProps {
  children: ReactNode;
}

/* ========================================
   NETRO AI — AUTHENTICATION LAYOUT
======================================== */

export default function AuthShell({ children }: AuthShellProps) {
  return (
    <main
      className='
        grid min-h-dvh bg-background
        lg:grid-cols-[1fr_0.95fr]
      '>
      {/* LEFT — AUTHENTICATION INTERFACE */}

      <section
        className='
          flex min-w-0 flex-col
          px-6 py-6 sm:px-12 sm:py-8
          lg:px-16
        '>
        {/* AUTHENTICATION NAVIGATION */}

        <header
          className='
            flex items-center
            justify-between gap-4
          '>
          <Link
            href='/'
            aria-label='Netro AI homepage'
            className='
              flex items-center gap-2.5
            '>
            <div
              className='
                flex size-10 items-center
                justify-center rounded-[14px]
                bg-foreground text-white
              '>
              <svg
                viewBox='0 0 32 32'
                fill='none'
                className='size-7'
                aria-hidden='true'>
                <path
                  d='M8 24V8L24 24V8'
                  stroke='currentColor'
                  strokeWidth='3'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                />
              </svg>
            </div>

            <span
              className='
                text-[24px] font-semibold
                tracking-[-0.065em]
              '>
              netro<span className='text-primary'>ai.</span>
            </span>
          </Link>

          <Link
            href='/'
            className='
              inline-flex items-center gap-2
              text-xs font-medium text-muted
              transition-colors
              hover:text-foreground
            '>
            <ArrowLeft size={15} />

            <span className='hidden sm:inline'>Back to home</span>

            <span className='sm:hidden'>Home</span>
          </Link>
        </header>

        {/* AUTHENTICATION CONTENT */}

        <div
          className='
            flex flex-1 items-center
            justify-center py-12 sm:py-16
          '>
          <div className='w-full max-w-[420px]'>{children}</div>
        </div>

        {/* AUTHENTICATION FOOTER */}

        <footer
          className='
            flex flex-wrap items-center
            justify-between gap-3
            border-t border-border/70 pt-5
            text-[11px] text-muted
          '>
          <span>© {new Date().getUTCFullYear()} Netro AI.</span>

          <span className='flex items-center gap-1.5'>
            <ShieldCheck size={14} />
            Passwordless authentication
          </span>
        </footer>
      </section>

      {/* RIGHT — NETRO INTELLIGENCE PANEL */}

      <aside
        className='
          relative isolate m-4 hidden
          flex-col items-center
          justify-center overflow-hidden
          rounded-[36px] border border-indigo-100
          bg-[#f2f3ff] px-10 py-16
          text-center lg:flex
        '>
        {/* BACKGROUND ATMOSPHERE */}

        <div
          aria-hidden='true'
          className='
            pointer-events-none absolute
            inset-0 -z-10
            bg-[radial-gradient(ellipse_at_50%_35%,#ffffff_0%,transparent_65%)]
          '
        />

        <div
          aria-hidden='true'
          className='
            pointer-events-none absolute
            -bottom-32 -right-32 -z-10
            size-96 rounded-full
            bg-indigo-300/30 blur-[110px]
          '
        />

        {/* BACKGROUND ORBITAL STRUCTURE */}

        <div
          aria-hidden='true'
          className='
            pointer-events-none absolute
            inset-0 -z-10 overflow-hidden
          '>
          <svg
            viewBox='0 0 600 800'
            fill='none'
            className='size-full'
            preserveAspectRatio='xMidYMid slice'>
            {[170, 230, 290, 350].map((radius) => (
              <circle
                key={radius}
                cx='300'
                cy='330'
                r={radius}
                stroke='#a5b4fc'
                strokeWidth='0.8'
                opacity='0.23'
              />
            ))}

            <path
              d='M0 330H600M300 0V800'
              stroke='#a5b4fc'
              strokeDasharray='4 10'
              opacity='0.2'
            />
          </svg>
        </div>

        {/* INTELLIGENCE CORE */}

        <div
          className='
            netro-visual-reveal relative
            w-full max-w-[340px]
          '>
          <LiquidCore size={340} />
        </div>

        {/* BRAND MESSAGE */}

        <div className='mt-8 max-w-md'>
          <div
            className='
              netro-reveal inline-flex
              items-center gap-2
              rounded-full border border-white
              bg-white/70 px-4 py-2
              text-[11px] font-medium text-primary
              backdrop-blur-xl
            '>
            <Fingerprint size={15} />
            Netro Intelligence
          </div>

          <h2
            className='
              netro-reveal mt-6
              text-balance text-[42px]
              font-semibold leading-[1.1]
              tracking-[-0.06em]
              xl:text-[50px]
            '
            style={{ animationDelay: '100ms' }}>
            The future begins with{' '}
            <span className='text-primary'>intelligence.</span>
          </h2>

          <p
            className='
              netro-reveal mx-auto mt-5
              max-w-sm text-sm
              leading-[1.85] text-muted
            '
            style={{ animationDelay: '200ms' }}>
            Your gateway to the Netro AI investment experience.
          </p>
        </div>

        {/* PANEL FOOTER */}

        <div
          className='
            absolute inset-x-8 bottom-8
            flex items-center justify-between
            border-t border-indigo-200/60
            pt-5 text-[11px] text-muted
          '>
          <span>Netro AI</span>

          <span>Intelligence in motion.</span>
        </div>
      </aside>
    </main>
  );
}
