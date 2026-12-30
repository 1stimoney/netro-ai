import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import RecentActivity from '@/components/dashboard/recent-activity';

/* ========================================
   NETRO AI — ACTIVITY PAGE METADATA
======================================== */

export const metadata: Metadata = {
  title: 'Activity',

  description: 'View your Netro AI account and financial activity.',

  robots: {
    index: false,
    follow: false,
  },
};

/* ========================================
   NETRO AI — PROTECTED ACTIVITY PAGE
======================================== */

export default async function ActivityPage() {
  // Validate the authenticated investor.
  await requireInvestorSession();

  return <RecentActivity variant='page' />;
}
