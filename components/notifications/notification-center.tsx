'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';

import { useMutation, useQuery } from 'convex/react';

import {
  Bell,
  ArrowLeft,
  ArrowUpRight,
  ShieldCheck,
  Sparkles,
  CheckCheck,
  Check,
  Mail,
  LoaderCircle,
  Info,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import type { Id } from '@/convex/_generated/dataModel';

import { LiquidEmpty } from '@/components/liquid/liquid-empty';

import {
  LiquidSkeleton,
  LiquidButton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

/* ========================================
   NETRO AI — NOTIFICATION FILTERS
======================================== */

const filters = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'security', label: 'Security' },
  { id: 'platform', label: 'Platform' },
] as const;

type NotificationFilter = (typeof filters)[number]['id'];

/* ========================================
   NOTIFICATION DATE FORMATTING
======================================== */

function formatNotificationDate(timestamp: number) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return (
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'UTC',
    }).format(date) + ' UTC'
  );
}

/* ========================================
   NOTIFICATION LOADING STATE
======================================== */

function NotificationSkeleton() {
  return (
    <div
      aria-busy='true'
      aria-label='Loading notifications'
      className='
        glass-card space-y-6
        rounded-[26px] border
        border-border p-5 sm:p-6
      '>
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className='flex items-start gap-3'>
          <LiquidSkeleton
            className='
                size-12 shrink-0
                rounded-[17px]
              '
          />

          <div className='flex-1 space-y-3'>
            <LiquidSkeleton className='h-3 w-20' />
            <LiquidSkeleton className='h-5 w-48 max-w-full' />
            <LiquidSkeleton className='h-3 w-full' />
            <LiquidSkeleton className='h-3 w-2/3' />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ========================================
   NETRO AI — NOTIFICATION CENTER
======================================== */

export default function NotificationCenter() {
  const { notify } = useLiquid();

  const [filter, setFilter] = useState<NotificationFilter>('all');

  const [pending, setPending] = useState<string | null>(null);

  const inFlight = useRef(false);

  /* REACTIVE NOTIFICATION QUERIES */

  const result = useQuery(api.notifications.inbox.list, { filter });

  const unread = useQuery(api.notifications.inbox.unreadCount, {});

  /* AUTHORIZED NOTIFICATION MUTATIONS */

  const setRead = useMutation(api.notifications.inbox.setRead);

  const markAllRead = useMutation(api.notifications.inbox.markAllRead);

  const unreadLabel = unread
    ? unread.hasMore
      ? '100+'
      : String(unread.count)
    : null;

  /* ======================================
     UPDATE INDIVIDUAL READ STATUS
  ====================================== */

  async function handleReadStatus(
    notificationId: Id<'notifications'>,
    read: boolean,
  ) {
    if (inFlight.current) return;

    inFlight.current = true;
    setPending(notificationId);

    try {
      await setRead({
        notificationId,
        read,
      });
    } catch {
      notify({
        type: 'error',
        title: 'Unable to update notification',
        message: 'Please try again.',
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  /* ======================================
     MARK ALL AS READ
  ====================================== */

  async function handleMarkAllRead() {
    if (inFlight.current || !unread || unread.count === 0) {
      return;
    }

    inFlight.current = true;
    setPending('all');

    try {
      const response = await markAllRead({});

      notify({
        type: 'success',

        title: response.hasMore
          ? 'Notifications updated'
          : "You're all caught up",

        message: response.hasMore
          ? '100 notifications were marked as read. Select Mark all as read again to process the remaining notifications.'
          : 'All unread notifications in this batch have been marked as read.',
      });
    } catch {
      notify({
        type: 'error',

        title: 'Unable to update notifications',

        message: 'Your notifications could not be updated. Please try again.',

        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  /* ======================================
     NOTIFICATION EMPTY STATE
  ====================================== */

  const emptyTitle =
    filter === 'unread'
      ? "You're all caught up."
      : filter === 'security'
        ? 'No security notifications.'
        : filter === 'platform'
          ? 'No platform notifications.'
          : 'No notifications yet.';

  const emptyDescription =
    filter === 'unread'
      ? 'You have no unread notifications.'
      : 'New notifications in this category will appear here.';

  return (
    <section aria-labelledby='notifications-heading' className='netro-reveal'>
      {/* ==================================
          PAGE HEADER
      ================================== */}

      <Link
        href='/dashboard'
        className='
          inline-flex items-center gap-2
          text-xs font-medium text-muted
          transition-colors hover:text-primary
        '>
        <ArrowLeft size={16} aria-hidden='true' />
        Back to dashboard
      </Link>

      <div
        className='
          mt-7 flex size-14 items-center
          justify-center rounded-[20px]
          bg-primary-light text-primary
        '>
        <Bell size={27} strokeWidth={1.7} aria-hidden='true' />
      </div>

      <h1
        id='notifications-heading'
        className='
          mt-5 text-[36px]
          font-semibold leading-tight
          tracking-[-0.055em]
          sm:text-[44px]
        '>
        Notifications
      </h1>

      <p className='mt-3 text-sm text-muted'>
        Stay connected to your Netro AI account.
      </p>
      <Link href='/activity' prefetch={false} className='mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover'>
        View financial and account activity <ArrowUpRight size={13} aria-hidden='true' />
      </Link>

      {/* ==================================
          UNREAD COUNT AND BULK ACTION
      ================================== */}

      <div
        className='
          mt-8 flex flex-wrap items-center
          justify-between gap-3
        '>
        <div aria-live='polite'>
          {unread === undefined ? (
            <LiquidSkeleton className='h-4 w-24' />
          ) : unread === null ? (
            <p className='text-xs text-muted'>Unread count unavailable</p>
          ) : (
            <p
              className='
                text-sm font-medium
                tabular-nums text-muted
              '>
              {unreadLabel} unread
            </p>
          )}
        </div>

        <LiquidButton
          variant='secondary'
          loading={pending === 'all'}
          loadingLabel='Updating...'
          disabled={pending !== null || !unread || unread.count === 0}
          onClick={handleMarkAllRead}
          className='min-h-10 text-xs'>
          <CheckCheck size={16} aria-hidden='true' />
          Mark all as read
        </LiquidButton>
      </div>

      {/* ==================================
          NOTIFICATION FILTERS
      ================================== */}

      <div
        role='group'
        aria-label='Filter notifications'
        className='
          mt-5 flex flex-wrap
          items-center gap-2
        '>
        {filters.map((item) => {
          const active = item.id === filter;

          return (
            <button
              key={item.id}
              type='button'
              aria-pressed={active}
              onClick={() => setFilter(item.id)}
              className={`
                inline-flex min-h-10
                items-center justify-center
                rounded-full border
                px-4 py-2
                text-xs font-medium
                transition-colors
                focus-visible:ring-2
                focus-visible:ring-primary
                focus-visible:ring-offset-2

                ${
                  active
                    ? `
                      border-foreground
                      bg-foreground
                      text-white
                    `
                    : `
                      border-border
                      bg-white/80 text-muted
                      hover:border-indigo-200
                      hover:text-primary
                    `
                }
              `}>
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ==================================
          NOTIFICATION CONTENT
      ================================== */}

      <div className='mt-5'>
        {/* LOADING */}

        {result === undefined ? (
          <NotificationSkeleton />
        ) : result === null ? (
          /* UNAUTHORIZED OR UNAVAILABLE */

          <div
            className='
              glass-card rounded-[28px]
              border border-border
              px-5 py-12
            '>
            <LiquidEmpty
              type='notifications'
              title='Notifications unavailable.'
              description='Your notification inbox could not be authorized.'
            />
          </div>
        ) : result.items.length === 0 ? (
          /* GENUINE EMPTY RESULT */

          <div
            className='
              glass-card rounded-[28px]
              border border-border
              bg-white/80 px-5 py-14
              sm:py-20
            '>
            <LiquidEmpty
              type='notifications'
              title={emptyTitle}
              description={emptyDescription}
            />
          </div>
        ) : (
          /* PERSISTENT NOTIFICATION LIST */

          <div
            className='
              glass-card overflow-hidden
              rounded-[28px] border
              border-border bg-white/80
            '>
            <ul className='divide-y divide-border/70'>
              {result.items.map((notification) => {
                const isUnread = notification.readAt === null;

                const updating = pending === notification.id;

                const isSecurity = notification.category === 'security';

                const Icon = isSecurity ? ShieldCheck : Sparkles;

                return (
                  <li
                    key={notification.id}
                    className={`
                      p-4 transition-colors
                      duration-200 sm:p-6
                      motion-reduce:transition-none

                      ${isUnread ? 'bg-indigo-50/40' : 'bg-white/70'}
                    `}>
                    <article
                      className='
                        flex items-start
                        gap-3 sm:gap-4
                      '>
                      {/* CATEGORY ICON */}

                      <div
                        className='
                          flex size-12 shrink-0
                          items-center justify-center
                          rounded-[17px]
                          bg-primary-light
                          text-primary sm:size-14
                        '>
                        <Icon size={24} strokeWidth={1.7} aria-hidden='true' />
                      </div>

                      {/* NOTIFICATION CONTENT */}

                      <div className='min-w-0 flex-1'>
                        <div
                          className='
                            flex items-center
                            gap-2
                          '>
                          <p
                            className='
                              text-[11px]
                              font-medium
                              text-primary
                            '>
                            {isSecurity ? 'Security' : 'Platform'}
                          </p>

                          {isUnread && (
                            <span
                              aria-label='Unread'
                              className='
                                size-2 rounded-full
                                bg-primary
                              '
                            />
                          )}
                        </div>

                        <h2
                          className='
                            mt-1.5 text-sm
                            font-semibold
                            sm:text-base
                          '>
                          {notification.title}
                        </h2>

                        <p
                          className='
                            mt-2 break-words
                            text-xs leading-[1.8]
                            text-muted sm:text-sm
                          '>
                          {notification.message}
                        </p>

                        <p
                          className='
                            mt-3 text-[10px]
                            leading-relaxed
                            text-muted sm:text-xs
                          '>
                          {formatNotificationDate(notification.createdAt)}
                        </p>

                        {/* READ STATUS ACTION */}

                        <button
                          type='button'
                          disabled={pending !== null}
                          aria-busy={updating}
                          onClick={() =>
                            handleReadStatus(notification.id, isUnread)
                          }
                          className='
                            mt-4 inline-flex
                            min-h-9 items-center
                            gap-1.5 rounded-lg
                            px-2.5 py-1.5
                            text-[11px]
                            font-medium text-primary
                            transition-colors
                            hover:bg-primary-light
                            disabled:opacity-50
                            focus-visible:ring-2
                            focus-visible:ring-primary
                          '>
                          {updating ? (
                            <LoaderCircle
                              size={14}
                              className='
                                animate-spin
                                motion-reduce:animate-none
                              '
                              aria-hidden='true'
                            />
                          ) : isUnread ? (
                            <Check size={14} aria-hidden='true' />
                          ) : (
                            <Mail size={14} aria-hidden='true' />
                          )}

                          {isUnread ? 'Mark as read' : 'Mark as unread'}
                        </button>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* ==================================
          NOTIFICATION HISTORY LIMIT
      ================================== */}

      {result?.hasMore && (
        <div
          className='
            mt-4 flex items-start gap-2
            rounded-[16px] border
            border-border bg-surface/70
            px-4 py-3
          '>
          <Info
            size={15}
            aria-hidden='true'
            className='
              mt-0.5 shrink-0 text-muted
            '
          />

          <p
            className='
              text-xs leading-relaxed
              text-muted
            '>
            Showing the latest 50 notifications in this category. Extended
            history will be available in a later update.
          </p>
        </div>
      )}

      <p
        className='
          mt-6 text-center text-[11px]
          leading-relaxed text-muted
        '>
        Account notifications are private and visible only within your
        authorized Netro AI account.
      </p>
    </section>
  );
}
