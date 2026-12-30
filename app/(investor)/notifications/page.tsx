import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import NotificationCenter from '@/components/notifications/notification-center';

/* ========================================
   NETRO AI — NOTIFICATION PAGE
======================================== */

export const metadata: Metadata = {
  title: 'Notifications',

  description: 'View your Netro AI account notifications and security alerts.',

  robots: {
    index: false,
    follow: false,
  },
};

/* ========================================
   PROTECTED NOTIFICATION CENTER
======================================== */

export default async function NotificationsPage() {
  await requireInvestorSession();

  return (
    <div className='mx-auto w-full max-w-[880px]'>
      <NotificationCenter />
    </div>
  );
}
