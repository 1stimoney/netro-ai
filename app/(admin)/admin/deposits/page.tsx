import type { Metadata } from 'next';

import AdminDepositsWorkspace from '@/components/payments/admin-deposits-workspace';

export const metadata: Metadata = {
  title: 'Deposit Operations',
  description: 'Monitor Flutterwave USD deposits and wallet credits.',
  robots: { index: false, follow: false },
};

export default function AdminDepositsPage() {
  return <AdminDepositsWorkspace />;
}
