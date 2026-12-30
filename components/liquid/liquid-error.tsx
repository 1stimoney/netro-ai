'use client';

import { useSyncExternalStore } from 'react';

import {
  ArrowUpRight,
  RefreshCw,
  Compass,
  WifiOff,
  TriangleAlert,
} from 'lucide-react';

/* ========================================
   NETRO LIQUID ERROR CONFIGURATION
======================================== */

export type LiquidErrorType = '404' | '500' | 'offline';

const errorStates = {
  '404': {
    code: '404',
    label: 'Navigation interruption',
    title: "You've drifted off course.",
    description:
      "The page you're looking for doesn't exist or may have moved to another location.",
    color: '#6366f1',
    icon: Compass,
    iconBackground: 'bg-indigo-50',
  },

  '500': {
    code: '500',
    label: 'System interruption',
    title: 'A temporary interruption.',
    description:
      'Something unexpected happened while loading this page. Please try again.',
    color: '#dc2626',
    icon: TriangleAlert,
    iconBackground: 'bg-red-50',
  },

  offline: {
    code: 'OFFLINE',
    label: 'Connection interruption',
    title: 'Connection interrupted.',
    description:
      'Your device appears to be offline. Check your internet connection before trying again.',
    color: '#b45309',
    icon: WifiOff,
    iconBackground: 'bg-amber-50',
  },
};

/* ========================================
   HOLOGRAPHIC ERROR CORE
======================================== */

function ErrorCore({ type }: { type: LiquidErrorType }) {
  const config = errorStates[type];
  const Icon = config.icon;

  return (
    <div
      aria-hidden='true'
      className='
        relative mx-auto aspect-square
        w-full max-w-[310px]
      '
      style={{ color: config.color }}>
      {/* AMBIENT ENERGY GLOW */}

      <div
        className='
          liquid-error-pulse absolute inset-[23%]
          rounded-full bg-current
          opacity-[0.08] blur-[45px]
        '
      />

      {/* HOLOGRAPHIC INTERFACE */}

      <svg
        viewBox='0 0 320 320'
        fill='none'
        className='absolute inset-0 size-full'>
        {/* STATIC ORBITAL RINGS */}

        {[78, 100, 121, 140].map((radius, index) => (
          <circle
            key={radius}
            cx='160'
            cy='160'
            r={radius}
            stroke='currentColor'
            strokeWidth='0.8'
            strokeDasharray={index % 2 === 0 ? '3 7' : undefined}
            opacity={0.18}
          />
        ))}

        {/* OUTER ROTATING RING */}

        <g className='liquid-error-orbit'>
          <circle
            cx='160'
            cy='160'
            r='116'
            stroke='currentColor'
            strokeWidth='3'
            strokeDasharray='65 38 15 32'
            strokeLinecap='round'
            opacity='0.5'
          />

          <circle cx='160' cy='44' r='4' fill='currentColor' />
        </g>

        {/* INNER COUNTER-ROTATING RING */}

        <g className='liquid-error-orbit-reverse'>
          <circle
            cx='160'
            cy='160'
            r='87'
            stroke='currentColor'
            strokeWidth='2'
            strokeDasharray='30 22'
            opacity='0.4'
          />

          <circle cx='247' cy='160' r='3.5' fill='currentColor' />
        </g>

        {/* CALIBRATION MARKERS */}

        {Array.from({ length: 72 }, (_, i) => {
          const angle = (i / 72) * Math.PI * 2;

          const inner = 130;
          const outer = i % 6 === 0 ? 138 : 134;

          return (
            <line
              key={i}
              x1={160 + Math.cos(angle) * inner}
              y1={160 + Math.sin(angle) * inner}
              x2={160 + Math.cos(angle) * outer}
              y2={160 + Math.sin(angle) * outer}
              stroke='currentColor'
              strokeWidth='1'
              opacity={i % 6 === 0 ? 0.55 : 0.2}
            />
          );
        })}

        {/* DIAGONAL ORBITAL PATH */}

        <ellipse
          cx='160'
          cy='160'
          rx='126'
          ry='46'
          transform='rotate(-35 160 160)'
          stroke='currentColor'
          strokeWidth='0.8'
          opacity='0.18'
        />
      </svg>

      {/* CENTRAL LIQUID GLASS CORE */}

      <div
        className='
          absolute left-1/2 top-1/2
          flex size-[43%]
          -translate-x-1/2 -translate-y-1/2
          flex-col items-center justify-center
          rounded-[32px] border border-white
          bg-white/90 backdrop-blur-2xl
          shadow-[0_12px_45px_rgba(17,24,39,0.08)]
        '>
        <div
          className={`
            flex size-10 items-center
            justify-center rounded-2xl
            ${config.iconBackground}
          `}>
          <Icon size={22} strokeWidth={1.6} />
        </div>

        <span
          className={`
            mt-2 font-semibold tracking-tighter
            ${type === 'offline' ? 'text-lg' : 'text-4xl'}
          `}>
          {config.code}
        </span>
      </div>
    </div>
  );
}

/* ========================================
   REUSABLE LIQUID ERROR INTERFACE
======================================== */

interface LiquidErrorProps {
  type: LiquidErrorType;
  onRetry?: () => void;
  reference?: string;
  homeHref?: string;
}

export default function LiquidError({
  type,
  onRetry,
  reference,
  homeHref = '/',
}: LiquidErrorProps) {
  const config = errorStates[type];

  function handleRetry() {
    if (onRetry) {
      onRetry();
      return;
    }

    window.location.reload();
  }

  return (
    <main
      className='
        relative isolate flex min-h-dvh
        items-center justify-center
        overflow-hidden bg-background
        px-6 py-12 sm:px-8
      '>
      {/* BACKGROUND ATMOSPHERE */}

      <div
        aria-hidden='true'
        className='
          pointer-events-none absolute
          inset-0 -z-10
          bg-[radial-gradient(ellipse_at_center,#eef2ff_0%,transparent_65%)]
          opacity-60
        '
      />

      <div className='w-full max-w-xl text-center'>
        {/* NETRO AI BRAND */}

        <a
          href={homeHref}
          aria-label='Netro AI homepage'
          className='
            netro-reveal inline-flex
            items-center gap-2.5
          '>
          <div
            className='
              flex size-10 items-center
              justify-center rounded-[14px]
              bg-foreground text-white
              shadow-[0_4px_15px_rgba(17,24,39,0.15)]
            '>
            <svg
              viewBox='0 0 40 40'
              fill='none'
              aria-hidden='true'
              className='size-7'>
              <path
                d='M10 29V11L30 29V11'
                stroke='currentColor'
                strokeWidth='3.8'
                strokeLinecap='round'
                strokeLinejoin='round'
              />
            </svg>
          </div>

          <span className='text-2xl font-semibold tracking-[-0.065em]'>
            netro<span className='text-primary'>ai.</span>
          </span>
        </a>

        {/* ANIMATED ERROR CORE */}

        <div
          className='netro-visual-reveal mt-5'
          style={{ animationDelay: '100ms' }}>
          <ErrorCore type={type} />
        </div>

        {/* SYSTEM STATUS LABEL */}

        <div
          className='
            netro-reveal inline-flex
            items-center gap-2 rounded-full
            border border-border bg-white/80
            px-4 py-2 backdrop-blur-xl
          '
          style={{ animationDelay: '200ms' }}>
          <span
            className='size-1.5 rounded-full'
            style={{ backgroundColor: config.color }}
          />

          <span
            className='
              text-[10px] font-medium uppercase
              tracking-[0.18em]
            '
            style={{ color: config.color }}>
            {config.label}
          </span>
        </div>

        {/* ERROR MESSAGE */}

        <h1
          className='
            netro-reveal mt-6 text-balance
            text-[clamp(2.4rem,5vw,4rem)]
            font-semibold leading-[1.08]
            tracking-[-0.06em]
          '
          style={{ animationDelay: '300ms' }}>
          {config.title}
        </h1>

        <p
          className='
            netro-reveal mx-auto mt-4
            max-w-md text-sm leading-[1.85]
            text-muted sm:text-base
          '
          style={{ animationDelay: '400ms' }}>
          {config.description}
        </p>

        {/* RECOVERY ACTIONS */}

        <div
          className='
            netro-reveal mt-8 flex flex-col
            items-center justify-center gap-3
            sm:flex-row
          '
          style={{ animationDelay: '500ms' }}>
          {type !== '404' && (
            <button
              type='button'
              onClick={handleRetry}
              className='
                group inline-flex w-full
                items-center justify-center gap-3
                rounded-full bg-foreground
                px-7 py-4 text-sm font-medium
                text-white transition-all
                duration-300 hover:bg-primary
                motion-safe:hover:-translate-y-0.5
                sm:w-auto
              '>
              Try again
              <RefreshCw
                size={17}
                className='
                  transition-transform duration-500
                  motion-safe:group-hover:rotate-90
                '
              />
            </button>
          )}

          <a
            href={homeHref}
            className={`
              group inline-flex w-full
              items-center justify-center gap-3
              rounded-full px-7 py-4
              text-sm font-medium
              transition-all duration-300
              motion-safe:hover:-translate-y-0.5
              sm:w-auto
              ${
                type === '404'
                  ? 'bg-foreground text-white hover:bg-primary'
                  : 'border border-border bg-white hover:bg-surface'
              }
            `}>
            Back to home
            <ArrowUpRight
              size={17}
              className='
                transition-transform
                motion-safe:group-hover:-translate-y-0.5
                motion-safe:group-hover:translate-x-0.5
              '
            />
          </a>
        </div>

        {/* OPTIONAL ERROR REFERENCE */}

        {reference && (
          <p className='mt-6 break-all font-mono text-[10px] text-muted'>
            Reference: {reference}
          </p>
        )}

        {/* SYSTEM SIGNATURE */}

        <div className='mt-10 flex items-center justify-center gap-3'>
          <span className='h-px w-6 bg-border' />

          <span className='h-px w-6 bg-border' />
        </div>
      </div>
    </main>
  );
}

/* ========================================
   RUNTIME ERROR ADAPTER
======================================== */

function subscribeToConnection(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);

  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

interface RuntimeErrorProps {
  error: unknown;
  retry?: () => void;
  unstable_retry?: () => void;
  reset?: () => void;
}

export function RuntimeLiquidError({
  error,
  retry,
  unstable_retry,
  reset,
}: RuntimeErrorProps) {
  const online = useSyncExternalStore(
    subscribeToConnection,
    () => navigator.onLine,
    () => true,
  );

  const reference =
    error instanceof Error &&
    'digest' in error &&
    typeof error.digest === 'string'
      ? error.digest
      : undefined;

  return (
    <LiquidError
      type={online ? '500' : 'offline'}
      reference={reference}
      onRetry={retry ?? unstable_retry ?? reset}
    />
  );
}
