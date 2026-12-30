import type { ReactNode } from 'react';

import {
  Wallet,
  Layers3,
  History,
  Bell,
  Search,
  FileText,
  Inbox,
} from 'lucide-react';

/* ========================================
   NETRO LIQUID — EMPTY STATE TYPES
======================================== */

export type EmptyStateType =
  | 'wallet'
  | 'investments'
  | 'activity'
  | 'notifications'
  | 'search'
  | 'documents'
  | 'default';

interface LiquidEmptyProps {
  type?: EmptyStateType;
  title?: string;
  description?: string;
  action?: ReactNode;
  size?: 'compact' | 'default';
  className?: string;
}

/* ========================================
   EMPTY STATE CONFIGURATION
======================================== */

const emptyStates = {
  wallet: {
    icon: Wallet,
    title: 'Your wallet awaits.',
    description:
      'No deposits have been recorded yet. Your funding history will appear here.',
  },

  investments: {
    icon: Layers3,
    title: 'Your investment journey starts here.',
    description:
      "You don't have any investments yet. Explore available opportunities when you're ready.",
  },

  activity: {
    icon: History,
    title: 'A fresh start.',
    description: 'Your account activity will appear here as you use Netro AI.',
  },

  notifications: {
    icon: Bell,
    title: "You're all caught up.",
    description: 'New account updates and notifications will appear here.',
  },

  search: {
    icon: Search,
    title: 'No matches found.',
    description: 'Try a different search term or adjust your filters.',
  },

  documents: {
    icon: FileText,
    title: 'No documents yet.',
    description: 'Your submitted documents will appear here.',
  },

  default: {
    icon: Inbox,
    title: 'Nothing here just yet.',
    description: 'New information will appear here when it becomes available.',
  },
};

/* ========================================
   HOLOGRAPHIC EMPTY STATE ILLUSTRATION
======================================== */

function EmptyIllustration({
  type,
  compact,
}: {
  type: EmptyStateType;
  compact: boolean;
}) {
  const Icon = emptyStates[type].icon;

  return (
    <div
      aria-hidden='true'
      className={`
        netro-visual-reveal relative
        mx-auto aspect-square
        ${compact ? 'w-[105px]' : 'w-[180px] sm:w-[200px]'}
      `}>
      {/* AMBIENT INDIGO GLOW */}

      <div
        className='
          absolute inset-[20%]
          rounded-full bg-indigo-200/45
          blur-[35px]
        '
      />

      {/* HOLOGRAPHIC ORBITAL GRAPHIC */}

      <svg
        viewBox='0 0 220 220'
        fill='none'
        className='absolute inset-0 size-full'>
        {/* ORBITAL RINGS */}

        {[55, 75, 94].map((radius, index) => (
          <circle
            key={radius}
            cx='110'
            cy='110'
            r={radius}
            stroke='#a5b4fc'
            strokeWidth='0.9'
            strokeDasharray={index === 1 ? undefined : '3 6'}
            opacity={0.45}
          />
        ))}

        {/* DIAGONAL ORBIT */}

        <ellipse
          cx='110'
          cy='110'
          rx='98'
          ry='42'
          transform='rotate(-30 110 110)'
          stroke='#818cf8'
          strokeWidth='0.9'
          opacity='0.3'
        />

        {/* RADIAL CALIBRATION MARKERS */}

        {!compact &&
          Array.from({ length: 36 }, (_, i) => {
            const angle = (i / 36) * Math.PI * 2;

            const inner = 99;
            const outer = i % 3 === 0 ? 104 : 101;

            return (
              <line
                key={i}
                x1={110 + Math.cos(angle) * inner}
                y1={110 + Math.sin(angle) * inner}
                x2={110 + Math.cos(angle) * outer}
                y2={110 + Math.sin(angle) * outer}
                stroke='#a5b4fc'
                strokeWidth='0.9'
                opacity='0.4'
              />
            );
          })}

        {/* ORBITAL PARTICLES */}

        <circle cx='44' cy='71' r='3.5' fill='#818cf8' opacity='0.8' />

        <circle cx='182' cy='154' r='4' fill='#a5b4fc' />

        <circle cx='85' cy='193' r='2.5' fill='#6366f1' opacity='0.5' />

        {/* DECORATIVE SPARKLES */}

        <path
          d='M178 44V58M171 51H185'
          stroke='#a5b4fc'
          strokeWidth='1.5'
          strokeLinecap='round'
        />

        <path
          d='M31 140V148M27 144H35'
          stroke='#c7d2fe'
          strokeWidth='1.5'
          strokeLinecap='round'
        />
      </svg>

      {/* DIMENSIONAL LIQUID GLASS ICON */}

      <div
        className='
          absolute left-1/2 top-1/2
          flex size-[48%]
          -translate-x-1/2 -translate-y-1/2
          items-center justify-center
          rounded-[28%] border border-white
          bg-white/90 backdrop-blur-2xl
          shadow-[0_12px_35px_rgba(99,102,241,0.12)]
        '>
        <div
          className='
            flex size-[76%]
            items-center justify-center
            rounded-[28%]
            bg-linear-to-br
            from-white to-indigo-100
            text-primary
          '>
          <Icon size={compact ? 24 : 38} strokeWidth={1.5} />
        </div>
      </div>
    </div>
  );
}

/* ========================================
   REUSABLE LIQUID EMPTY STATE
======================================== */

export function LiquidEmpty({
  type = 'default',
  title,
  description,
  action,
  size = 'default',
  className = '',
}: LiquidEmptyProps) {
  const config = emptyStates[type];

  const compact = size === 'compact';

  return (
    <div
      className={`
        relative isolate flex
        flex-col items-center justify-center
        overflow-hidden text-center
        ${compact ? 'px-4 py-6' : 'px-6 py-12 sm:py-16'}
        ${className}
      `}>
      {/* SUBTLE BACKGROUND ATMOSPHERE */}

      <div
        aria-hidden='true'
        className='
          pointer-events-none absolute
          inset-0 -z-10
          bg-[radial-gradient(ellipse_at_center,#eef2ff_0%,transparent_70%)]
          opacity-40
        '
      />

      {/* EMPTY STATE ILLUSTRATION */}

      <EmptyIllustration type={type} compact={compact} />

      {/* ANIMATED TITLE */}

      <h3
        className={`
          netro-reveal text-balance
          font-semibold leading-tight
          tracking-[-0.04em] text-foreground
          ${compact ? 'mt-2 text-base' : 'mt-5 text-xl sm:text-2xl'}
        `}
        style={{ animationDelay: '80ms' }}>
        {title ?? config.title}
      </h3>

      {/* ANIMATED DESCRIPTION */}

      <p
        className={`
          netro-reveal mx-auto mt-3
          max-w-sm leading-[1.85]
          text-muted
          ${compact ? 'text-xs' : 'text-sm'}
        `}
        style={{ animationDelay: '160ms' }}>
        {description ?? config.description}
      </p>

      {/* OPTIONAL ACTION */}

      {action && (
        <div
          className={`
            netro-reveal flex
            items-center justify-center
            ${compact ? 'mt-4' : 'mt-7'}
          `}
          style={{ animationDelay: '240ms' }}>
          {action}
        </div>
      )}
    </div>
  );
}
