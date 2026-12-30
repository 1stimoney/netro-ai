import type { Metadata } from 'next';

import AuthShell from '@/components/auth/auth-shell';

import AuthForm from '@/components/auth/auth-form';

import { requireGuest } from '@/lib/auth/guards';

export const metadata: Metadata = {
  title: 'Sign in',

  description:
    'Sign in to your Netro AI account using passwordless email verification.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function LoginPage() {
  await requireGuest();

  return (
    <AuthShell>
      <AuthForm mode='login' enabled={process.env.NODE_ENV === 'development'} />
    </AuthShell>
  );
}
