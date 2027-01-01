import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import DepositWorkspace from '@/components/payments/deposit-workspace';

export const metadata: Metadata = {
  title: 'Deposit funds',

  description: 'Manage simulated USD deposit requests.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function DepositPage() {
  await requireInvestorSession();

  return <DepositWorkspace />;
}
