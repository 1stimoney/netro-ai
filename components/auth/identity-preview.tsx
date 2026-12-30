'use client';

import { useState } from 'react';

import { useConvexAuth, useQuery } from 'convex/react';

import {
  ShieldCheck,
  ShieldAlert,
  Fingerprint,
  LogOut,
  CheckCircle2,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidButton, LiquidScreen } from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

import Link from 'next/link';

import { signOut } from '@/lib/auth/auth-client';

/* ========================================
   NETRO AI — IDENTITY DIAGNOSTICS
======================================== */

export default function IdentityPreview() {
  const { notify } = useLiquid();

  const { isLoading, isAuthenticated } = useConvexAuth();

  const investor = useQuery(
    api.auth.identity.current,

    isAuthenticated ? {} : 'skip',
  );

  const [loggingOut, setLoggingOut] = useState(false);

  /* ======================================
     SESSION LOGOUT
  ====================================== */

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await signOut();

      window.location.replace('/login');
    } catch {
      notify({
        type: 'error',

        title: 'Unable to sign out',

        message: 'Your session could not be revoked. Please try again.',
      });

      setLoggingOut(false);
    }
  }

  /* ======================================
     LOADING STATE
  ====================================== */

  if (isLoading || (isAuthenticated && investor === undefined)) {
    return (
      <LiquidScreen
        title='Verifying your identity.'
        message='Establishing a trusted connection to Netro AI.'
      />
    );
  }

  const authorized = isAuthenticated && investor != null;

  return (
    <main
      className='
        flex min-h-dvh items-center
        justify-center bg-background
        px-5 py-12
      '>
      <section
        className='
          netro-reveal glass-card
          w-full max-w-[520px]
          rounded-[32px] border
          border-border p-7
          sm:p-10
        '>
        {/* NETRO AI BRAND */}

        <p
          className='
            text-[26px] font-semibold
            tracking-[-0.065em]
          '>
          netro<span className='text-primary'>ai.</span>
        </p>

        <p
          className='
            mt-2 text-xs font-medium
            text-primary
          '>
          Identity diagnostics
        </p>

        {/* AUTHORIZATION STATUS */}

        <div
          className={`
            netro-visual-reveal
            mt-8 flex size-20
            items-center justify-center
            rounded-[26px]

            ${
              authorized
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-primary-light text-primary'
            }
          `}>
          {authorized ? (
            <ShieldCheck size={38} strokeWidth={1.5} />
          ) : (
            <ShieldAlert size={38} strokeWidth={1.5} />
          )}
        </div>

        <h1
          className='
            mt-6 text-[34px]
            font-semibold leading-tight
            tracking-[-0.055em]
          '>
          {authorized ? 'Identity verified.' : 'Access not authorized.'}
        </h1>

        <p
          className='
            mt-4 text-sm
            leading-relaxed text-muted
          '>
          {authorized
            ? 'Your Netro AI session has been successfully authenticated and authorized by Convex.'
            : '"No authorized investor session is currently available. Sign in to your Netro AI account to continue."'}
        </p>

        {/* CONNECTION DETAILS */}

        <div
          className='
            mt-7 space-y-4
            rounded-[22px]
            border border-border
            bg-surface p-5
          '>
          <div
            className='
              flex items-center
              justify-between gap-4
            '>
            <span className='text-xs text-muted'>Convex JWT</span>

            <span className='text-xs font-medium'>
              {isAuthenticated ? 'Verified' : 'Not verified'}
            </span>
          </div>

          <div
            className='
              flex items-center
              justify-between gap-4
              border-t border-border pt-4
            '>
            <span className='text-xs text-muted'>Investor authorization</span>

            <span className='text-xs font-medium'>
              {authorized ? 'Authorized' : 'Denied'}
            </span>
          </div>

          {authorized && investor && (
            <>
              <div
                className='
                  border-t border-border pt-4
                '>
                <p className='text-xs text-muted'>Email address</p>

                <p
                  className='
                    mt-2 break-all
                    text-sm font-medium
                  '>
                  {investor.email}
                </p>
              </div>

              <div
                className='
                  flex justify-between gap-4
                  border-t border-border pt-4
                '>
                <span className='text-xs text-muted'>Account role</span>

                <span
                  className='
                    text-xs font-medium capitalize
                  '>
                  {investor.role}
                </span>
              </div>

              <div
                className='
                  flex justify-between gap-4
                  border-t border-border pt-4
                '>
                <span className='text-xs text-muted'>Email verified</span>

                <CheckCircle2 size={17} className='text-emerald-600' />
              </div>
            </>
          )}
        </div>

        {/* LOGOUT */}

        {isAuthenticated && (
          <LiquidButton
            variant='secondary'
            loading={loggingOut}
            loadingLabel='Signing out...'
            onClick={handleLogout}
            className='mt-6 w-full'>
            <LogOut size={17} />
            Sign out
          </LiquidButton>
        )}

        {!authorized && (
          <Link
            href='/login'
            className='
      mt-6 flex h-14 w-full
      items-center justify-center
      rounded-full bg-foreground
      text-sm font-medium text-white
      transition-opacity hover:opacity-90
    '>
            Sign in to Netro AI
          </Link>
        )}

        {/* DEVELOPMENT NOTICE */}

        <div
          className='
            mt-7 flex items-start gap-2
            border-t border-border pt-5
          '>
          <Fingerprint size={16} className='shrink-0 text-primary' />

          <p
            className='
              text-[11px] leading-relaxed
              text-muted
            '>
            Development authentication diagnostics. No financial operations are
            enabled.
          </p>
        </div>
      </section>
    </main>
  );
}
