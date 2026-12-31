import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import AccountSecurity from '@/components/profile/account-security';

export const metadata: Metadata = {
  title: 'Account Security',

  description: 'Manage your authenticated Netro AI account sessions.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function AccountSecurityPage() {
  await requireInvestorSession();

  return <AccountSecurity />;
}
