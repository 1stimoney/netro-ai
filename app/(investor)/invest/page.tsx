import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import InvestmentWorkspace from '@/components/investments/investment-workspace';

export const metadata: Metadata = {
  title: 'Investments',
  description: 'Explore Netro AI simulated investment opportunities and track your positions.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function InvestPage() {
  await requireInvestorSession();

  return <InvestmentWorkspace />;
}
