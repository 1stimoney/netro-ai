import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import WalletWorkspace from '@/components/wallet/wallet-workspace';

export const metadata: Metadata = {
  title: 'Wallet',

  description: 'View your Netro AI wallet and recorded asset balances.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function WalletPage() {
  await requireInvestorSession();

  return <WalletWorkspace />;
}
