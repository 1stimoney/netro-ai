import { Suspense, type ReactNode } from 'react';

import { requireInvestorSession } from '@/lib/auth/guards';

import InvestorShell from '@/components/dashboard/investor-shell';

import { LiquidScreen } from '@/components/liquid/liquid-loading';

/* ========================================
   AUTHENTICATED INVESTOR LAYOUT
======================================== */

async function ProtectedLayout({ children }: { children: ReactNode }) {
  await requireInvestorSession();

  return <InvestorShell>{children}</InvestorShell>;
}

export default function InvestorLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <LiquidScreen
          title='Preparing your workspace.'
          message='Validating your Netro AI session.'
        />
      }>
      <ProtectedLayout>{children}</ProtectedLayout>
    </Suspense>
  );
}
