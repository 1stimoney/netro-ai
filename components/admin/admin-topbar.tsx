'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';

import { signOut } from '@/lib/auth/auth-client';
import { useLiquid } from '@/components/liquid/liquid-provider';
import { LiquidButton } from '@/components/liquid/liquid-loading';

export default function AdminTopbar() {
  const router = useRouter();
  const { notify } = useLiquid();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    if (pending) return;

    setPending(true);

    try {
      await signOut();
      router.replace('/login');
      router.refresh();
    } catch {
      notify({
        type: 'error',
        title: 'Unable to sign out',
        message: 'Your session could not be closed. Please try again.',
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <LiquidButton
      variant='secondary'
      loading={pending}
      loadingLabel='Signing out...'
      onClick={() => void handleSignOut()}
      className='min-h-10 px-4 py-2 text-xs'>
      <LogOut size={15} aria-hidden='true' />
      Sign out
    </LiquidButton>
  );
}
