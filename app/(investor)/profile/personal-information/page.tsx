import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import PersonalInformation from '@/components/profile/personal-information';

/* ========================================
   NETRO AI — PERSONAL INFORMATION PAGE
======================================== */

export const metadata: Metadata = {
  title: 'Personal Information',

  description: 'Update your Netro AI personal account information.',

  robots: {
    index: false,
    follow: false,
  },
};

/* ========================================
   PROTECTED PROFILE EDITOR
======================================== */

export default async function PersonalInformationPage() {
  await requireInvestorSession();

  return <PersonalInformation />;
}
