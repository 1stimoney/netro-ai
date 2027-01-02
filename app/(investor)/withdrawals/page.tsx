import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';
import WithdrawalWorkspace from '@/components/withdrawals/withdrawal-workspace';

export const metadata: Metadata = {
  title: 'Crypto Withdrawals',
  description: 'Request USDT TRC20 or Bitcoin withdrawals from your Netro AI wallet.',
  robots: { index: false, follow: false },
};

export default async function WithdrawalsPage() {
  await requireInvestorSession();
  return <WithdrawalWorkspace />;
}
