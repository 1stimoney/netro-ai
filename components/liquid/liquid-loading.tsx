import type { ReactNode, ButtonHTMLAttributes } from 'react';

/* ========================================
   NETRO LIQUID — AI CORE
======================================== */

interface LiquidCoreProps {
  size?: number;
  className?: string;
}

export function LiquidCore({ size = 180, className = '' }: LiquidCoreProps) {
  return (
    <div
      aria-hidden='true'
      className={`
        relative mx-auto aspect-square
        max-w-full text-primary ${className}
      `}
      style={{ width: size }}>
      {/* AMBIENT ENERGY */}

      <div
        className='
          netro-loader-energy absolute inset-[25%]
          rounded-full bg-indigo-300/30
          blur-[35px]
        '
      />

      <svg
        viewBox='0 0 260 260'
        fill='none'
        className='absolute inset-0 size-full'>
        {/* STATIC ORBITAL RINGS */}

        {[57, 74, 92, 108].map((radius) => (
          <circle
            key={radius}
            cx='130'
            cy='130'
            r={radius}
            stroke='currentColor'
            strokeWidth='0.8'
            strokeDasharray='3 6'
            opacity='0.25'
          />
        ))}

        {/* OUTER ROTATING ORBIT */}

        <g className='netro-loader-orbit'>
          <circle
            cx='130'
            cy='130'
            r='99'
            stroke='currentColor'
            strokeWidth='2.5'
            strokeDasharray='58 24 12 35'
            strokeLinecap='round'
            opacity='0.65'
          />

          <circle cx='130' cy='31' r='3.5' fill='currentColor' />
        </g>

        {/* COUNTER-ROTATING ORBIT */}

        <g className='netro-loader-orbit-reverse'>
          <circle
            cx='130'
            cy='130'
            r='72'
            stroke='#818cf8'
            strokeWidth='2'
            strokeDasharray='28 17'
            opacity='0.8'
          />

          <circle cx='202' cy='130' r='3' fill='#818cf8' />
        </g>

        {/* RADIAL CALIBRATION MARKERS */}

        {Array.from({ length: 60 }, (_, i) => {
          const angle = (i / 60) * Math.PI * 2;
          const outer = i % 5 === 0 ? 121 : 117;

          return (
            <line
              key={i}
              x1={130 + Math.cos(angle) * 112}
              y1={130 + Math.sin(angle) * 112}
              x2={130 + Math.cos(angle) * outer}
              y2={130 + Math.sin(angle) * outer}
              stroke='currentColor'
              strokeWidth='0.9'
              opacity={i % 5 === 0 ? 0.55 : 0.2}
            />
          );
        })}

        {/* DIAGONAL ENERGY PATH */}

        <ellipse
          cx='130'
          cy='130'
          rx='108'
          ry='36'
          transform='rotate(-35 130 130)'
          stroke='currentColor'
          strokeWidth='0.8'
          opacity='0.15'
        />

        {/* CENTRAL INTELLIGENCE CORE */}

        <circle cx='130' cy='130' r='42' fill='white' stroke='#c7d2fe' />

        <circle cx='130' cy='130' r='35' stroke='#e0e7ff' />

        {/* NETRO BRAND MARK */}

        <path
          d='M114 149V111L146 149V111'
          stroke='currentColor'
          strokeWidth='5'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
      </svg>
    </div>
  );
}

/* ========================================
   FULL-PAGE LOADING INTERFACE
======================================== */

interface LiquidScreenProps {
  title?: string;
  message?: string;
  fullScreen?: boolean;
  className?: string;
}

export function LiquidScreen({
  title = 'Preparing your experience.',
  message = 'Loading your Netro AI workspace.',
  fullScreen = true,
  className = '',
}: LiquidScreenProps) {
  return (
    <div
      role='status'
      aria-live='polite'
      aria-atomic='true'
      className={`
        relative isolate flex
        items-center justify-center
        overflow-hidden bg-background
        px-6 py-12 text-center
        ${fullScreen ? 'min-h-dvh' : 'min-h-[280px]'}
        ${className}
      `}>
      {/* BACKGROUND ATMOSPHERE */}

      <div
        aria-hidden='true'
        className='
          pointer-events-none absolute
          inset-0 -z-10
          bg-[radial-gradient(ellipse_at_center,#eef2ff_0%,transparent_65%)]
          opacity-70
        '
      />

      <div className='w-full max-w-md'>
        <LiquidCore size={220} />

        <h2
          className='
            netro-reveal mt-6
            text-balance text-2xl
            font-semibold tracking-[-0.045em]
            sm:text-3xl
          '>
          {title}
        </h2>

        <p
          className='
            netro-reveal mx-auto mt-3
            max-w-sm text-sm leading-relaxed
            text-muted
          '
          style={{ animationDelay: '100ms' }}>
          {message}
        </p>

        {/* INDETERMINATE LOADING INDICATOR */}

        <div
          aria-hidden='true'
          className='
            relative mx-auto mt-8
            h-[3px] w-28 overflow-hidden
            rounded-full bg-indigo-100
          '>
          <div
            className='
              netro-loader-track absolute
              inset-y-0 left-0 w-2/5
              rounded-full bg-primary
            '
          />
        </div>
      </div>
    </div>
  );
}

/* ========================================
   LIQUID SKELETON
======================================== */

interface LiquidSkeletonProps {
  className?: string;
}

export function LiquidSkeleton({
  className = 'h-4 w-full',
}: LiquidSkeletonProps) {
  return (
    <div
      aria-hidden='true'
      className={`
        netro-skeleton relative
        overflow-hidden rounded-xl
        bg-[#e9ebf1] ${className}
      `}
    />
  );
}

/* ========================================
   LIQUID BUTTON
======================================== */

interface LiquidButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingLabel?: string;
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger';
}

const buttonVariants = {
  primary: 'bg-foreground text-white hover:bg-primary-hover',

  secondary: 'border border-border bg-white text-foreground hover:bg-surface',

  danger: 'bg-red-600 text-white hover:bg-red-700',
};

export function LiquidButton({
  loading = false,
  loadingLabel = 'Processing...',
  children,
  variant = 'primary',
  disabled,
  className = '',
  type = 'button',
  ...props
}: LiquidButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={`
        relative inline-grid min-h-12
        grid-cols-1 items-center
        justify-items-center gap-2
        rounded-full px-6 py-3.5
        text-sm font-medium
        transition-colors duration-300

        motion-safe:enabled:hover:-translate-y-0.5
        motion-safe:enabled:active:scale-[0.98]

        disabled:cursor-not-allowed
        disabled:opacity-60

        ${buttonVariants[variant]}
        ${className}
      `}>
      {/* RESERVE THE ORIGINAL CONTENT WIDTH */}

      <span
        aria-hidden={loading}
        className={`
          col-start-1 row-start-1
          flex items-center justify-center
          gap-2
          ${loading ? 'invisible' : ''}
        `}>
        {children}
      </span>

      {loading && (
        <span
          className='
            col-start-1 row-start-1
            flex items-center justify-center
            gap-2.5
          '>
          <svg
            aria-hidden='true'
            viewBox='0 0 24 24'
            fill='none'
            className='
              size-4 shrink-0
              motion-safe:animate-spin
            '>
            <circle
              cx='12'
              cy='12'
              r='9'
              stroke='currentColor'
              strokeWidth='2'
              opacity='0.25'
            />

            <path
              d='M12 3a9 9 0 0 1 9 9'
              stroke='currentColor'
              strokeWidth='2'
              strokeLinecap='round'
            />
          </svg>

          {loadingLabel}
        </span>
      )}
    </button>
  );
}
