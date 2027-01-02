import type { Metadata } from 'next';

import AuthShell from '@/components/auth/auth-shell';

import AuthForm from '@/components/auth/auth-form';

import { requireGuest } from '@/lib/auth/guards';

export const metadata: Metadata = {
  title: 'Create your account',

  description:
    'Create your Netro AI account using passwordless email verification.',

  robots: {
    index: false,
    follow: false,
  },
};

export default async function RegisterPage() {
  await requireGuest();

  return (
    <AuthShell>
      <AuthForm
        mode='register'
        enabled={
          process.env.AUTH_REGISTRATION_MODE !== 'login_only' &&
          (process.env.NODE_ENV === 'development' ||
            process.env.AUTH_REGISTRATION_MODE === 'production')
        }
      />
    </AuthShell>
  );
}
