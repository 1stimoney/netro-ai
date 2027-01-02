import type { Metadata } from 'next';

import AdminActivityWorkspace from '@/components/activity/admin-activity-workspace';

export const metadata: Metadata = {
  title: 'Platform Activity',
  description: 'Review platform-wide financial and account activity.',
  robots: { index: false, follow: false },
};

export default function AdminActivityPage() {
  return <AdminActivityWorkspace />;
}
