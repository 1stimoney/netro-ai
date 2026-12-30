import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import ProfileWorkspace from '@/components/profile/profile-workspace';

/* ========================================
   NETRO AI — PROFILE PAGE METADATA
======================================== */

export const metadata: Metadata = {
  title: 'Your Profile',

  description:
    'Manage your Netro AI personal information, identity verification and account settings.',

  robots: {
    index: false,
    follow: false,
  },
};

/* ========================================
   NETRO AI — PROTECTED PROFILE PAGE
======================================== */

export default async function ProfilePage() {
  await requireInvestorSession();

  return <ProfileWorkspace />;
}
