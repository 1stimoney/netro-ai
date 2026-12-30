'use client';

import Link from 'next/link';

import { useQuery } from 'convex/react';

import {
  Database,
  CheckCircle2,
  ArrowUpRight,
  Server,
  ShieldCheck,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidScreen } from '@/components/liquid/liquid-loading';

/* ========================================
   BACKEND CONNECTION PREVIEW
======================================== */

export default function BackendPreview() {
  const health = useQuery(api.health.check);

  /* ACTUAL BACKEND LOADING STATE */

  if (health === undefined) {
    return (
      <LiquidScreen
        title='Connecting to Netro AI.'
        message='Establishing a connection to our backend.'
      />
    );
  }

  return (
    <main
      className='
        relative isolate flex min-h-dvh
        items-center justify-center
        overflow-hidden bg-surface
        px-6 py-12
      '>
      {/* BACKGROUND ATMOSPHERE */}

      <div
        aria-hidden='true'
        className='
          pointer-events-none absolute
          inset-0 -z-10
          bg-[radial-gradient(ellipse_at_center,#eef2ff_0%,transparent_65%)]
        '
      />

      <div
        className='
          netro-visual-reveal w-full max-w-lg
          rounded-[36px] border border-white
          bg-white/90 p-7 backdrop-blur-2xl
          shadow-[0_15px_60px_rgba(17,24,39,0.06)]
          sm:p-10
        '>
        {/* DATABASE ICON */}

        <div
          className='
            relative mx-auto flex size-20
            items-center justify-center
            rounded-[26px] border border-indigo-100
            bg-primary-light text-primary
          '>
          <Database size={36} strokeWidth={1.5} />

          <div
            className='
              absolute -bottom-1 -right-1
              flex size-8 items-center
              justify-center rounded-full
              border-4 border-white
              bg-emerald-500 text-white
            '>
            <CheckCircle2 size={15} />
          </div>
        </div>

        {/* SUCCESS MESSAGE */}

        <div className='mt-7 text-center'>
          <div
            className='
              inline-flex items-center gap-2
              rounded-full bg-emerald-50
              px-3 py-1.5 text-[11px]
              font-medium text-emerald-700
            '>
            <span className='size-1.5 rounded-full bg-emerald-500' />
            Backend responding
          </div>

          <h1
            className='
              mt-5 text-3xl font-semibold
              tracking-[-0.055em]
              sm:text-4xl
            '>
            Connection established.
          </h1>

          <p
            className='
              mx-auto mt-4 max-w-sm
              text-sm leading-relaxed text-muted
            '>
            {health.message}
          </p>
        </div>

        {/* BACKEND INFORMATION */}

        <dl
          className='
            mt-8 divide-y divide-border/70
            rounded-[24px] border border-border/70
            bg-surface/60 px-5
          '>
          <div className='flex items-center justify-between gap-3 py-4'>
            <dt className='flex items-center gap-2 text-xs text-muted'>
              <Server size={16} />
              Service
            </dt>

            <dd className='text-right text-xs font-medium'>{health.service}</dd>
          </div>

          <div className='flex items-center justify-between gap-3 py-4'>
            <dt className='flex items-center gap-2 text-xs text-muted'>
              <Database size={16} />
              Backend
            </dt>

            <dd className='text-xs font-medium'>Convex</dd>
          </div>

          <div className='flex items-center justify-between gap-3 py-4'>
            <dt className='flex items-center gap-2 text-xs text-muted'>
              <ShieldCheck size={16} />
              Test result
            </dt>

            <dd className='text-xs font-medium text-emerald-600'>
              {health.status === 'online' ? 'Successful' : 'Unavailable'}
            </dd>
          </div>
        </dl>

        {/* NAVIGATION */}

        <Link
          href='/'
          className='
            mt-7 flex w-full items-center
            justify-center gap-2
            rounded-full bg-foreground
            px-6 py-4 text-sm font-medium
            text-white transition-colors
            hover:bg-primary-hover
          '>
          Return to homepage
          <ArrowUpRight size={17} />
        </Link>

        <p
          className='
            mt-5 text-center font-mono
            text-[9px] uppercase
            tracking-[0.16em] text-muted
          '>
          Netro AI / Development Environment
        </p>
      </div>
    </main>
  );
}
