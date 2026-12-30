'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';

import { Bell, LogOut, LoaderCircle } from 'lucide-react';

import { api } from '@/convex/_generated/api';

import ProfileAvatar from '@/components/profile/profile-avatar';

interface DashboardHeaderProps {
  investor: {
    firstName: string | null;
    lastName: string | null;
  };

  loggingOut: boolean;
  onLogout: () => void;
}

/* ========================================
   NETRO AI — DASHBOARD HEADER
======================================== */

export default function DashboardHeader({
  investor,
  loggingOut,
  onLogout,
}: DashboardHeaderProps) {
  const unread = useQuery(api.notifications.inbox.unreadCount, {});

  const hasUnread = unread !== undefined && unread !== null && unread.count > 0;

  const unreadLabel = unread
    ? unread.hasMore
      ? '100+'
      : String(unread.count)
    : null;

  const displayName =
    [investor.firstName, investor.lastName]
      .map((name) => name?.trim())
      .filter(Boolean)
      .join(' ') || 'Investor';

  return (
    <header
      className='
        sticky top-0 z-30
        border-b border-border/70
        bg-white/80 backdrop-blur-2xl
      '>
      <div
        className='
          mx-auto flex min-h-[76px]
          max-w-[1440px] items-center
          justify-between gap-2
          px-3 sm:px-8 lg:px-12
        '>
        {/* NETRO AI BRAND */}

        <Link
          href='/dashboard'
          aria-label='Netro AI dashboard'
          className='
            flex shrink-0 items-center
            gap-2 sm:gap-2.5
          '>
          <div
            className='
              flex size-9 items-center
              justify-center rounded-[13px]
              bg-foreground text-white
              sm:size-10
            '>
            <svg
              viewBox='0 0 32 32'
              fill='none'
              className='size-6 sm:size-7'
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
              text-[22px] font-semibold
              tracking-[-0.065em]
              sm:text-[26px]
            '>
            netro<span className='text-primary'>ai.</span>
          </span>
        </Link>

        {/* WORKSPACE CONTROLS */}

        <div
          className='
            flex min-w-0 items-center
            gap-1.5 sm:gap-3
          '>
          {/* NOTIFICATION BELL */}

          <Link
            href='/notifications'
            prefetch={false}
            aria-label={
              hasUnread
                ? `Notifications, ${unreadLabel} unread`
                : 'Notifications'
            }
            className='
              group relative flex size-11
              shrink-0 items-center
              justify-center rounded-full
              border border-border
              bg-white/70 text-foreground
              transition-colors
              hover:border-indigo-200
              hover:bg-primary-light
              hover:text-primary
            '>
            <Bell
              size={19}
              strokeWidth={1.75}
              aria-hidden='true'
              className={hasUnread ? 'text-primary' : undefined}
            />

            {hasUnread && (
              <span
                aria-hidden='true'
                className='
                  netro-reveal absolute
                  -right-1 -top-1
                  flex h-5 min-w-5
                  items-center justify-center
                  rounded-full border-2
                  border-white bg-primary
                  px-1 text-[9px]
                  font-semibold leading-none
                  text-white tabular-nums
                '>
                {unreadLabel}
              </span>
            )}
          </Link>

          {/* LIVE PROFILE AVATAR */}

          <Link
            href='/profile'
            prefetch={false}
            aria-label='Your profile'
            className='
              group flex min-w-0
              items-center gap-2.5
              rounded-full
            '>
            <ProfileAvatar
              firstName={investor.firstName}
              lastName={investor.lastName}
            />

            <div className='hidden min-w-0 md:block'>
              <p className='max-w-36 truncate text-xs font-semibold'>
                {displayName}
              </p>

              <p className='mt-0.5 text-[11px] text-muted'>Investor account</p>
            </div>
          </Link>

          {/* SECURE LOGOUT */}

          <button
            type='button'
            onClick={onLogout}
            disabled={loggingOut}
            aria-label='Sign out'
            aria-busy={loggingOut}
            className='
              flex size-11 shrink-0
              items-center justify-center
              rounded-full border
              border-border bg-white/70
              text-muted transition-colors
              hover:border-red-200
              hover:bg-red-50
              hover:text-red-600
              disabled:opacity-50
            '>
            {loggingOut ? (
              <LoaderCircle
                size={18}
                className='
                  animate-spin
                  motion-reduce:animate-none
                '
                aria-hidden='true'
              />
            ) : (
              <LogOut size={18} strokeWidth={1.7} aria-hidden='true' />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
