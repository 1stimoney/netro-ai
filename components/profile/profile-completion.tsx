'use client';

import { useId } from 'react';
import Link from 'next/link';

import { useQuery } from 'convex/react';

import {
  ClipboardCheck,
  MailCheck,
  UserRound,
  CalendarDays,
  Globe,
  MapPin,
  CheckCircle2,
  Circle,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidSkeleton } from '@/components/liquid/liquid-loading';

interface ProfileCompletionProps {
  variant?: 'full' | 'compact';
}

const stepIcons = {
  email: MailCheck,
  name: UserRound,
  birth_date: CalendarDays,
  country: Globe,
  address: MapPin,
};

/* ========================================
   CIRCULAR PROFILE PROGRESS
======================================== */

function ProgressRing({
  percentage,
  completed,
}: {
  percentage: number;
  completed: boolean;
}) {
  const radius = 44;

  const circumference = 2 * Math.PI * radius;

  const offset = circumference * (1 - percentage / 100);

  return (
    <div
      role='progressbar'
      aria-label='Profile completion'
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percentage}
      className='relative size-24 shrink-0'>
      <svg viewBox='0 0 110 110' className='size-full' aria-hidden='true'>
        <circle
          cx='55'
          cy='55'
          r={radius}
          fill='none'
          stroke='currentColor'
          strokeWidth='7'
          className='text-indigo-100'
        />

        <circle
          cx='55'
          cy='55'
          r={radius}
          fill='none'
          stroke='currentColor'
          strokeWidth='7'
          strokeLinecap='round'
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform='rotate(-90 55 55)'
          className={`
            transition-all duration-700
            motion-reduce:transition-none

            ${completed ? 'text-emerald-500' : 'text-primary'}
          `}
        />
      </svg>

      <div className='absolute inset-0 flex items-center justify-center'>
        <span
          aria-hidden='true'
          className='
            text-[23px] font-semibold
            tracking-tight tabular-nums
          '>
          {percentage}%
        </span>
      </div>
    </div>
  );
}

/* ========================================
   PROFILE COMPLETION COMPONENT
======================================== */

export default function ProfileCompletion({
  variant = 'full',
}: ProfileCompletionProps) {
  const headingId = useId();

  const completion = useQuery(api.profile.completion.current, {});

  const compact = variant === 'compact';

  const cardClassName = `
    netro-reveal glass-card
    min-w-0 rounded-[26px]
    border border-border bg-white/90
    p-5 sm:p-6
  `;

  /* LOADING */

  if (completion === undefined) {
    return (
      <div
        aria-busy='true'
        aria-label='Loading profile completion'
        className={`${cardClassName} space-y-4`}>
        <LiquidSkeleton className='h-5 w-40' />
        <LiquidSkeleton className='h-8 w-52 max-w-full' />
        <LiquidSkeleton className='h-3 w-full rounded-full' />

        {!compact &&
          Array.from({ length: 5 }).map((_, index) => (
            <LiquidSkeleton key={index} className='h-10 rounded-xl' />
          ))}
      </div>
    );
  }

  /* UNAUTHORIZED OR UNAVAILABLE */

  if (completion === null) {
    return (
      <p role='status' className='text-xs text-muted'>
        Profile completion is unavailable.
      </p>
    );
  }

  const { completed, percentage, completedSteps, totalSteps, steps } =
    completion;

  const missing = steps.filter((step) => !step.complete);

  const personalInformationMissing = missing.some(
    (step) => step.id !== 'email',
  );

  const emailMissing = missing.some((step) => step.id === 'email');

  const heading = completed ? 'Profile complete' : 'Complete your profile';

  return (
    <section aria-labelledby={headingId} className={cardClassName}>
      {/* COMPLETION HEADER */}

      <div className='flex items-center justify-between gap-4'>
        <div className='min-w-0'>
          <div
            className='
              flex items-center gap-1.5
              text-xs font-medium text-primary
            '>
            <ClipboardCheck size={15} aria-hidden='true' />
            Account setup
          </div>

          <h2
            id={headingId}
            className='
              mt-2 text-[23px] font-semibold
              leading-tight tracking-[-0.04em]
            '>
            {heading}
          </h2>

          <p className='mt-2 text-xs leading-relaxed text-muted'>
            {completedSteps} of {totalSteps} requirements completed
          </p>
        </div>

        {!compact && (
          <ProgressRing percentage={percentage} completed={completed} />
        )}

        {compact && (
          <span
            className={`
              shrink-0 text-[30px]
              font-semibold tracking-tight
              tabular-nums

              ${completed ? 'text-emerald-700' : 'text-primary'}
            `}>
            {percentage}%
          </span>
        )}
      </div>

      {/* COMPACT PROGRESS BAR */}

      {compact && (
        <>
          <div
            role='progressbar'
            aria-label='Profile completion'
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percentage}
            className='
              mt-5 h-2.5 w-full
              overflow-hidden rounded-full
              bg-indigo-100
            '>
            <div
              className={`
                h-full rounded-full
                transition-all duration-700
                motion-reduce:transition-none

                ${completed ? 'bg-emerald-500' : 'bg-primary'}
              `}
              style={{
                width: `${percentage}%`,
              }}
            />
          </div>

          {missing.length > 0 && (
            <div className='mt-4 flex flex-wrap gap-2'>
              {missing.map((step) => (
                <span
                  key={step.id}
                  className='
                    rounded-full border
                    border-border bg-surface
                    px-3 py-1.5
                    text-[11px] text-muted
                  '>
                  {step.label}
                </span>
              ))}
            </div>
          )}
        </>
      )}

      {/* FULL PROFILE CHECKLIST */}

      {!compact && (
        <ul className='mt-5 divide-y divide-border/70 border-t border-border'>
          {steps.map((step) => {
            const Icon = stepIcons[step.id] ?? ClipboardCheck;

            return (
              <li key={step.id} className='flex items-center gap-3 py-3'>
                <div
                  className={`
                    flex size-10 shrink-0
                    items-center justify-center
                    rounded-[14px]

                    ${
                      step.complete
                        ? 'bg-emerald-50 text-emerald-600'
                        : 'bg-gray-100 text-muted'
                    }
                  `}>
                  <Icon size={19} strokeWidth={1.7} aria-hidden='true' />
                </div>

                <div className='min-w-0 flex-1'>
                  <p className='text-xs font-medium'>{step.label}</p>

                  <p className='mt-1 text-[10px] text-muted'>
                    {step.complete ? 'Completed' : 'Required'}
                  </p>
                </div>

                {step.complete ? (
                  <CheckCircle2
                    size={19}
                    className='shrink-0 text-emerald-600'
                    aria-hidden='true'
                  />
                ) : (
                  <Circle
                    size={19}
                    className='shrink-0 text-gray-300'
                    aria-hidden='true'
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* NEXT REQUIRED ACTION */}

      {personalInformationMissing && (
        <Link
          href='/profile/personal-information'
          prefetch={false}
          className='
            mt-5 flex min-h-12 w-full
            items-center justify-center
            gap-2 rounded-full
            bg-foreground px-4 py-3
            text-center text-xs font-semibold
            text-white transition-colors
            hover:bg-primary-hover
            focus-visible:ring-2
            focus-visible:ring-primary
            focus-visible:ring-offset-2
          '>
          Complete personal information
          <ArrowUpRight size={16} aria-hidden='true' />
        </Link>
      )}

      {emailMissing && (
        <p className='mt-4 text-xs leading-relaxed text-muted'>
          Email verification is required. Contact the account administrator if
          your verification status is incorrect.
        </p>
      )}

      {/* COMPLETION AND KYC NOTICE */}

      <div
        className='
          mt-4 flex items-start gap-2
          rounded-[16px] bg-primary-light/50
          p-3
        '>
        <ShieldCheck
          size={16}
          aria-hidden='true'
          className='mt-0.5 shrink-0 text-primary'
        />

        <p className='text-[11px] leading-relaxed text-muted'>
          {completed
            ? 'Your basic profile is complete. Identity verification and financial eligibility remain separate requirements.'
            : 'Profile completion helps prepare your account for identity verification. A profile photo and gender are optional.'}
        </p>
      </div>
    </section>
  );
}
