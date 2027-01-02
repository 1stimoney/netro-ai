import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import PortfolioWorkspace from '@/components/investments/portfolio-workspace';

export const metadata: Metadata = {
  title: 'My Investment Portfolio',
  description: 'View your Netro AI investment positions, simulated returns and return history.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function PortfolioPage() {
  await requireInvestorSession();

  return <PortfolioWorkspace />;
}
