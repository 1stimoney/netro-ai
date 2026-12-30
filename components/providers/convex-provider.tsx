'use client';

import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';

import { ConvexReactClient, ConvexProviderWithAuth } from 'convex/react';

/* ========================================
   NETRO AI — CONVEX CLIENT
======================================== */

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

if (!convexUrl) {
  throw new Error('NEXT_PUBLIC_CONVEX_URL is not configured.');
}

const convex = new ConvexReactClient(convexUrl);

/* ========================================
   AUTHENTICATION STATE
======================================== */

type AuthState = 'loading' | 'authenticated' | 'unauthenticated';

/* ========================================
   CUSTOM NETRO AUTHENTICATION HOOK
======================================== */

function useNetroAuth() {
  const [state, setState] = useState<AuthState>('loading');

  /* CHECK EXISTING BROWSER SESSION */

  useEffect(() => {
    const controller = new AbortController();

    async function initialize() {
      try {
        const response = await fetch('/api/auth/session', {
          method: 'POST',

          credentials: 'same-origin',

          headers: {
            'Content-Type': 'application/json',
          },

          body: JSON.stringify({
            operation: 'current',
          }),

          cache: 'no-store',

          signal: controller.signal,
        });

        const result = response.ok ? await response.json() : null;

        if (controller.signal.aborted) {
          return;
        }

        setState(
          result?.ok === true && result?.authenticated === true
            ? 'authenticated'
            : 'unauthenticated',
        );
      } catch {
        if (!controller.signal.aborted) {
          setState('unauthenticated');
        }
      }
    }

    void initialize();

    return () => {
      controller.abort();
    };
  }, []);

  /* ISSUE OR REFRESH ACCESS TOKEN */

  const fetchAccessToken = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/token', {
        method: 'POST',

        credentials: 'same-origin',

        cache: 'no-store',
      });

      if (response.status === 401) {
        setState('unauthenticated');

        return null;
      }

      if (!response.ok) {
        return null;
      }

      const result = await response.json();

      if (result.ok !== true || typeof result.token !== 'string') {
        return null;
      }

      return result.token;
    } catch {
      return null;
    }
  }, []);

  /* PROVIDE AUTH STATE TO CONVEX */

  return useMemo(
    () => ({
      isLoading: state === 'loading',

      isAuthenticated: state === 'authenticated',

      fetchAccessToken,
    }),

    [state, fetchAccessToken],
  );
}

/* ========================================
   AUTHENTICATED CONVEX PROVIDER
======================================== */

export default function ConvexClientProvider({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ConvexProviderWithAuth client={convex} useAuth={useNetroAuth}>
      {children}
    </ConvexProviderWithAuth>
  );
}
