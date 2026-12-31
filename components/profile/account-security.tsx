'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';

import {
  ArrowLeft,
  ArrowUpRight,
  ShieldCheck,
  ShieldAlert,
  MailCheck,
  Monitor,
  Globe,
  LogOut,
  Clock3,
  History,
  ChevronRight,
  CheckCircle2,
  LockKeyhole,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

const cardClassName =
  'glass-card rounded-[26px] border border-border bg-white/90 p-5 sm:p-7';

interface SessionInformation {
  id: Id<'sessions'>;
  createdAt: number;
  expiresAt: number;
}

function formatDate(timestamp: number) {
  return (
    new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(new Date(timestamp)) + ' UTC'
  );
}

function getErrorMessage(error: unknown) {
  if (error instanceof ConvexError && typeof error.data === 'string') {
    return error.data;
  }

  return 'The operation could not be confirmed. Check your active sessions before retrying.';
}

// Individual session row.

function SessionRow({
  session,
  current = false,
  disabled = false,
  loading = false,
  onRevoke,
}: {
  session: SessionInformation;
  current?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onRevoke?: () => void;
}) {
  const Icon = current ? Monitor : Globe;

  return (
    <article className='rounded-[20px] border border-border p-4 sm:p-5'>
      <div className='flex items-start gap-3'>
        <div
          className={`flex size-12 shrink-0 items-center justify-center rounded-[16px] ${
            current ? 'bg-primary-light text-primary' : 'bg-surface text-muted'
          }`}>
          <Icon size={23} strokeWidth={1.7} aria-hidden='true' />
        </div>

        <div className='min-w-0 flex-1'>
          <h3 className='text-sm font-semibold'>
            {current ? 'Current session' : 'Other session'}
          </h3>

          <p
            className={`mt-1 text-xs ${
              current ? 'text-emerald-700' : 'text-muted'
            }`}>
            {current ? 'This browser session' : 'Authenticated session'}
          </p>

          <div className='mt-3 space-y-1.5 text-[11px] leading-relaxed text-muted'>
            <p>Signed in: {formatDate(session.createdAt)}</p>

            <p>Expires: {formatDate(session.expiresAt)}</p>
          </div>
        </div>

        {current && (
          <CheckCircle2
            size={20}
            className='shrink-0 text-emerald-600'
            aria-label='Current authenticated session'
          />
        )}
      </div>

      {!current && onRevoke && (
        <LiquidButton
          variant='secondary'
          loading={loading}
          loadingLabel='Revoking session...'
          disabled={disabled}
          onClick={onRevoke}
          className='mt-4 w-full text-red-600 sm:w-auto'>
          <LogOut size={15} aria-hidden='true' />
          Revoke session
        </LiquidButton>
      )}
    </article>
  );
}

// Loading state.

function SecuritySkeleton() {
  return (
    <section
      aria-busy='true'
      aria-label='Loading account security'
      className='mx-auto max-w-[880px] space-y-6'>
      <LiquidSkeleton className='h-4 w-28' />
      <LiquidSkeleton className='h-10 w-64 max-w-full' />
      <LiquidSkeleton className='h-36 rounded-[26px]' />
      <LiquidSkeleton className='h-72 rounded-[26px]' />
      <LiquidSkeleton className='h-24 rounded-[24px]' />
    </section>
  );
}

// Main account security workspace.

export default function AccountSecurity() {
  const { notify } = useLiquid();
  const confirm = useConfirm();

  const data = useQuery(api.auth.session_management.list, {});

  const revokeSession = useMutation(api.auth.session_management.revokeSession);

  const revokeOtherSessions = useMutation(
    api.auth.session_management.revokeOtherSessions,
  );

  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');

  const inFlight = useRef(false);

  async function handleRevoke(session: SessionInformation) {
    if (inFlight.current) return;

    inFlight.current = true;
    setPending(session.id);
    setError('');

    try {
      const approved = await confirm({
        title: 'Revoke this session?',

        description:
          'The selected session will lose access to your Netro AI account. Your current session will remain active.',

        variant: 'danger',
        confirmLabel: 'Revoke session',
        cancelLabel: 'Cancel',

        details: [
          {
            label: 'Signed in',
            value: formatDate(session.createdAt),
          },
        ],
      });

      if (!approved) return;

      const result = await revokeSession({
        sessionId: session.id,
      });

      notify({
        type: 'success',

        title: result.revoked ? 'Session revoked' : 'Session already inactive',

        message: result.revoked
          ? 'The selected session can no longer authorize protected account operations.'
          : 'The selected session has already expired or been revoked.',
      });
    } catch (error) {
      const message = getErrorMessage(error);

      setError(message);

      notify({
        type: 'error',
        title: 'Unable to revoke session',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  async function handleRevokeOthers() {
    if (inFlight.current || !data || data.otherSessions.length === 0) {
      return;
    }

    inFlight.current = true;
    setPending('all');
    setError('');

    try {
      const approved = await confirm({
        title: 'Sign out all other sessions?',

        description:
          'Your other active sessions will be revoked, up to 100 at a time. You will remain signed in on this session.',

        variant: 'danger',
        confirmLabel: 'Sign out other sessions',
        cancelLabel: 'Keep sessions',
      });

      if (!approved) return;

      const result = await revokeOtherSessions();

      notify({
        type: result.hasMore ? 'warning' : 'success',

        title: result.hasMore
          ? 'Session revocation partially completed'
          : result.revokedCount > 0
            ? 'Other sessions signed out'
            : 'No other active sessions',

        message: result.hasMore
          ? `${result.revokedCount} sessions revoked. Repeat this operation to revoke the remaining sessions.`
          : `${result.revokedCount} sessions revoked. Your current session remains active.`,

        durationMs: 6500,
      });
    } catch (error) {
      const message = getErrorMessage(error);

      setError(message);

      notify({
        type: 'error',
        title: 'Unable to revoke other sessions',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  if (data === undefined) {
    return <SecuritySkeleton />;
  }

  if (data === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Your account security information is unavailable.
      </p>
    );
  }

  const busy = pending !== null;
  const otherCount = data.otherSessions.length;
  const totalCount = otherCount + 1;

  return (
    <section
      aria-labelledby='security-heading'
      className='netro-reveal mx-auto w-full min-w-0 max-w-[880px] space-y-6'>
      <Link
        href='/profile'
        prefetch={false}
        className='inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-primary'>
        <ArrowLeft size={16} aria-hidden='true' />
        Back to profile
      </Link>

      <div>
        <div className='flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <ShieldCheck size={28} strokeWidth={1.6} aria-hidden='true' />
        </div>

        <h1
          id='security-heading'
          className='mt-5 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
          Account security
        </h1>

        <p className='mt-3 text-sm leading-relaxed text-muted'>
          Manage authenticated sessions and protect access to your Netro AI
          account.
        </p>
      </div>

      {/* Authentication method */}

      <section
        aria-labelledby='authentication-heading'
        className={cardClassName}>
        <h2 id='authentication-heading' className='text-lg font-semibold'>
          Authentication
        </h2>

        <div className='mt-5 flex items-start gap-3'>
          <div
            className={`flex size-12 shrink-0 items-center justify-center rounded-[16px] ${
              data.emailVerified
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-gray-100 text-muted'
            }`}>
            <MailCheck size={24} aria-hidden='true' />
          </div>

          <div className='min-w-0 flex-1'>
            <h3 className='text-sm font-semibold'>Email verification</h3>

            <p className='mt-1 text-xs text-muted'>
              Passwordless sign-in using email codes.
            </p>

            <p
              className={`mt-2 text-xs font-medium ${
                data.emailVerified ? 'text-emerald-700' : 'text-muted'
              }`}>
              {data.emailVerified ? 'Email verified' : 'Email not verified'}
            </p>
          </div>

          {data.emailVerified && (
            <CheckCircle2
              size={20}
              className='shrink-0 text-emerald-600'
              aria-hidden='true'
            />
          )}
        </div>

        <div className='mt-5 flex items-start gap-2 rounded-2xl bg-surface p-4'>
          <LockKeyhole
            size={17}
            className='shrink-0 text-primary'
            aria-hidden='true'
          />

          <p className='text-xs leading-relaxed text-muted'>
            Additional authentication factors for financial operations are not
            enabled yet.
          </p>
        </div>
      </section>

      {/* Active sessions */}

      <section
        aria-labelledby='sessions-heading'
        aria-busy={busy}
        className={`${cardClassName} space-y-5`}>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div>
            <h2 id='sessions-heading' className='text-lg font-semibold'>
              Active sessions
            </h2>

            <p className='mt-1 text-xs text-muted'>
              Review and manage access to your account.
            </p>
          </div>

          <span
            aria-live='polite'
            className='rounded-full bg-primary-light px-3 py-2 text-xs font-medium text-primary tabular-nums'>
            {data.hasMore ? `${totalCount}+` : totalCount}{' '}
            {totalCount === 1 ? 'session' : 'sessions'}
          </span>
        </div>

        <SessionRow session={data.currentSession} current />

        <div className='space-y-3'>
          <h3 className='text-xs font-semibold text-muted'>Other sessions</h3>

          {otherCount === 0 ? (
            <div className='flex flex-col items-center rounded-[22px] border border-border bg-surface/60 px-5 py-7 text-center'>
              <ShieldCheck
                size={30}
                strokeWidth={1.6}
                className='text-primary'
                aria-hidden='true'
              />

              <p className='mt-3 text-sm font-semibold'>
                No other active sessions
              </p>

              <p className='mt-2 max-w-xs text-xs leading-relaxed text-muted'>
                There are no other unexpired, unrevoked sessions recorded for
                your account.
              </p>
            </div>
          ) : (
            data.otherSessions.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                disabled={busy}
                loading={pending === session.id}
                onRevoke={() => handleRevoke(session)}
              />
            ))
          )}
        </div>

        {data.hasMore && (
          <p
            role='status'
            className='rounded-2xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-800'>
            Showing the first 50 other active sessions. Additional sessions
            remain in your account.
          </p>
        )}

        {error && (
          <p
            role='alert'
            className='rounded-2xl border border-red-100 bg-red-50 p-4 text-xs leading-relaxed text-red-700'>
            {error}
          </p>
        )}

        {otherCount > 0 && (
          <LiquidButton
            variant='danger'
            loading={pending === 'all'}
            loadingLabel='Revoking other sessions...'
            disabled={busy}
            onClick={handleRevokeOthers}
            className='w-full'>
            <LogOut size={17} aria-hidden='true' />
            Sign out all other sessions
          </LiquidButton>
        )}

        <div className='flex items-start gap-2 text-[11px] leading-relaxed text-muted'>
          <Clock3 size={15} className='shrink-0' aria-hidden='true' />

          <div>
            <p>Last checked: {formatDate(data.checkedAt)}</p>

            <p className='mt-1'>
              Sessions expire automatically. Reload this page to refresh the
              time-based status.
            </p>
          </div>
        </div>
      </section>

      {/* Security history */}

      <Link
        href='/notifications'
        prefetch={false}
        className={`${cardClassName} group flex items-center gap-3 transition-colors hover:border-indigo-200`}>
        <div className='flex size-12 shrink-0 items-center justify-center rounded-[16px] bg-primary-light text-primary'>
          <History size={23} aria-hidden='true' />
        </div>

        <div className='min-w-0 flex-1'>
          <h2 className='text-sm font-semibold'>Security activity</h2>

          <p className='mt-1 text-xs leading-relaxed text-muted'>
            Review sign-in and revocation notifications. Select the Security
            filter in your inbox.
          </p>
        </div>

        <ChevronRight
          size={18}
          className='shrink-0 text-muted group-hover:text-primary'
          aria-hidden='true'
        />
      </Link>

      {/* Security guidance */}

      <section className='rounded-[24px] border border-indigo-100 bg-primary-light/60 p-5'>
        <div className='flex items-start gap-3'>
          <ShieldAlert
            size={24}
            className='shrink-0 text-primary'
            aria-hidden='true'
          />

          <div>
            <h2 className='text-sm font-semibold'>
              Notice an unfamiliar session?
            </h2>

            <p className='mt-2 text-xs leading-relaxed text-muted'>
              Revoke any session you do not recognize and review the security of
              your email account. Never share verification codes with anyone.
            </p>

            <Link
              href='/notifications'
              prefetch={false}
              className='mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary'>
              Review account alerts
              <ArrowUpRight size={14} aria-hidden='true' />
            </Link>
          </div>
        </div>
      </section>

      <p className='border-t border-border/70 pt-5 text-center text-[11px] text-muted'>
        Netro AI · Account security
      </p>
    </section>
  );
}
