'use client';

import type { ReactNode } from 'react';

import ConvexClientProvider from './convex-provider';

import { LiquidProvider } from '@/components/liquid/liquid-provider';

import { ConfirmProvider } from '@/components/liquid/liquid-confirm';

/* ========================================
   NETRO AI — GLOBAL APPLICATION PROVIDERS
======================================== */

export default function AppProviders({ children }: { children: ReactNode }) {
  return (
    <LiquidProvider>
      <ConfirmProvider>
        <ConvexClientProvider>{children}</ConvexClientProvider>
      </ConfirmProvider>
    </LiquidProvider>
  );
}
