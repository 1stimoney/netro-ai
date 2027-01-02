import type { Metadata } from 'next';

import AdminInvestmentsWorkspace from '@/components/investments/admin-investments-workspace';

export const metadata: Metadata = {
  title: 'Investment Management',
  description: 'Manage investment products, simulated returns and investor positions.',
  robots: { index: false, follow: false },
};

export default function AdminInvestmentsPage() {
  return <AdminInvestmentsWorkspace />;
}
