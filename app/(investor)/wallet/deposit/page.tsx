import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import FlutterwaveDepositWorkspace from '@/components/payments/flutterwave-deposit-workspace';

export const metadata: Metadata = {
  title: 'Deposit funds',

  description: 'Make USD deposits through Flutterwave Inline.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function DepositPage() {
  await requireInvestorSession();

  return <FlutterwaveDepositWorkspace />;
}
