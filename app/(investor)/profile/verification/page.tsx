import type { Metadata } from 'next';

import { requireInvestorSession } from '@/lib/auth/guards';

import VerificationWorkspace from '@/components/kyc/verification_workspace';

export const metadata: Metadata = {
  title: 'Identity Verification',

  description: 'Prepare and manage your Netro AI identity verification.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function VerificationPage() {
  await requireInvestorSession();

  return <VerificationWorkspace />;
}
