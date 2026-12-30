import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import ProfilePhoto from '@/components/profile/profile-photo';

export const metadata: Metadata = {
  title: 'Profile Photo',

  description: 'Manage your Netro AI account photograph.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function ProfilePhotoPage() {
  await requireInvestorSession();

  return <ProfilePhoto />;
}
