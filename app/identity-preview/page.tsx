import type { Metadata } from 'next';

import { notFound } from 'next/navigation';

import IdentityPreview from '@/components/auth/identity-preview';

export const metadata: Metadata = {
  title: 'Identity Diagnostics',

  robots: {
    index: false,
    follow: false,
  },
};

export default function IdentityPreviewPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }

  return <IdentityPreview />;
}
