import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import WorkspacePlaceholder from '@/components/dashboard/workspace-placeholder';

export const metadata: Metadata = {
  title: 'Investments',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function InvestPage() {
  await requireInvestorSession();

  return <WorkspacePlaceholder section='invest' />;
}
