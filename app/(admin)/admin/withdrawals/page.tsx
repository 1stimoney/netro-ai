import type { Metadata } from 'next';

import AdminWithdrawalsWorkspace from '@/components/withdrawals/admin-withdrawals-workspace';

export const metadata: Metadata = {
  title: 'Withdrawal Operations',
  description: 'Review and process Netro AI crypto withdrawal requests.',
  robots: { index: false, follow: false },
};

export default function AdminWithdrawalsPage() {
  return <AdminWithdrawalsWorkspace />;
}
