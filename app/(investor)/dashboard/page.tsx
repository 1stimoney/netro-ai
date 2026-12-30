import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import DashboardOverview from '@/components/dashboard/dashboard-overview';

export const metadata: Metadata = {
  title: 'Investor Dashboard',

  description: 'Your personal Netro AI investor workspace.',

  robots: {
    index: false,
    follow: false,
  },
};

/* ========================================
   NETRO AI — INVESTOR DASHBOARD
======================================== */

export default async function DashboardPage() {
  // Server-side authorization.
  await requireInvestorSession();

  return <DashboardOverview />;
}
