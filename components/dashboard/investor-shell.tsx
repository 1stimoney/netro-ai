'use client';

import { useState, useRef, type ReactNode } from 'react';

import { useConvexAuth, useQuery } from 'convex/react';

import {
  ShieldCheck,
  ShieldAlert,
  LogOut,
  RefreshCw,
  UserRound,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidButton, LiquidScreen } from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

import BottomNavigation from './bottom-navigation';

import { signOut } from '@/lib/auth/auth-client';
import DashboardHeader from './dashboard-header';

/* ========================================
   NETRO AI — INVESTOR WORKSPACE SHELL
======================================== */

export default function InvestorShell({ children }: { children: ReactNode }) {
  const { notify } = useLiquid();

  const { isLoading, isAuthenticated } = useConvexAuth();

  const investor = useQuery(
    api.auth.identity.current,
    isAuthenticated ? {} : 'skip',
  );

  const [loggingOut, setLoggingOut] = useState(false);

  const logoutInFlight = useRef(false);

  /* ======================================
     SECURE LOGOUT
  ====================================== */

  async function handleLogout() {
    if (logoutInFlight.current) return;

    logoutInFlight.current = true;

    setLoggingOut(true);

    try {
      await signOut();

      // Reset Convex authentication state.
      window.location.replace('/login');
    } catch {
      logoutInFlight.current = false;

      setLoggingOut(false);

      notify({
        type: 'error',

        title: 'Unable to sign out',

        message: 'Your session could not be revoked. Please try again.',

        durationMs: 6500,
      });
    }
  }

  /* ======================================
     AUTHENTICATION LOADING STATE
  ====================================== */

  if (isLoading || (isAuthenticated && investor === undefined)) {
    return (
      <LiquidScreen
        title='Preparing your workspace.'
        message='Verifying your Netro AI session.'
      />
    );
  }

  /* ======================================
     UNAUTHORIZED SESSION STATE
  ====================================== */

  if (!isAuthenticated || !investor) {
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
            w-full max-w-[440px]
            rounded-[30px] border
            border-border p-7
            text-center sm:p-9
          '>
          <div
            className='
              mx-auto flex size-20
              items-center justify-center
              rounded-[26px]
              bg-primary-light text-primary
            '>
            <ShieldAlert size={38} strokeWidth={1.5} />
          </div>

          <h1
            className='
              mt-6 text-[30px]
              font-semibold leading-tight
              tracking-[-0.055em]
            '>
            Workspace unavailable.
          </h1>

          <p
            className='
              mt-4 text-sm leading-relaxed
              text-muted
            '>
            Your session could not be authorized. It may have expired, been
            revoked, or encountered a connection problem.
          </p>

          <LiquidButton
            onClick={() => window.location.reload()}
            disabled={loggingOut}
            className='mt-7 w-full'>
            <RefreshCw size={16} />
            Retry connection
          </LiquidButton>

          <LiquidButton
            variant='secondary'
            loading={loggingOut}
            loadingLabel='Signing out...'
            onClick={handleLogout}
            className='mt-3 w-full'>
            <LogOut size={16} />
            Return to sign in
          </LiquidButton>
        </section>
      </main>
    );
  }

  /* ======================================
     AUTHENTICATED WORKSPACE
  ====================================== */

  return (
    <div className='min-h-dvh bg-background'>
      {/* WORKSPACE HEADER */}

      <DashboardHeader
        investor={investor}
        loggingOut={loggingOut}
        onLogout={handleLogout}
      />

      {/* PROTECTED PAGE CONTENT */}

      <main
        className='
    netro-investor-content
    mx-auto max-w-[1440px]
    px-5 pt-8
    sm:px-8 lg:px-12
  '>
        {children}
      </main>

      {/* PERSISTENT INVESTOR NAVIGATION */}

      <BottomNavigation />
    </div>
  );
}
