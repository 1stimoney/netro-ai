import type { Metadata } from 'next';

import AdminKycWorkspace from '@/components/kyc/admin-kyc-workspace';

export const metadata: Metadata = {
  title: 'Identity Verification Operations',
  description: 'Review and verify Netro AI investor identity applications.',
  robots: { index: false, follow: false },
};

export default function AdminKycPage() {
  return <AdminKycWorkspace />;
}
