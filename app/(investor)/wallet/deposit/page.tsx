import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import FlutterwaveDepositWorkspace from '@/components/payments/flutterwave-deposit-workspace';

export const metadata: Metadata = {
  title: 'Deposit funds',

  description: 'Make secure USD card deposits.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function DepositPage() {
  await requireInvestorSession();

  return <FlutterwaveDepositWorkspace />;
}
