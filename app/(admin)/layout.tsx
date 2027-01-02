import type { ReactNode } from 'react';
import Link from 'next/link';

import { requireAdminSession } from '@/lib/auth/guards';
import AdminTopbar from '@/components/admin/admin-topbar';

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAdminSession();

  return (
    <main className='min-h-dvh bg-background px-4 py-6 sm:px-8 sm:py-8'>
      <header className='mx-auto mb-8 flex w-full max-w-[1240px] flex-wrap items-center justify-between gap-4 border-b border-border pb-5'>
        <div>
          <Link href='/admin/withdrawals' className='text-sm font-semibold tracking-tight'>
            Netro AI <span className='font-normal text-muted'>/ Admin</span>
          </Link>
          <p className='mt-1 text-[11px] text-muted'>{session.user.email}</p>
        </div>
        <AdminTopbar />
      </header>
      <div className='mx-auto w-full max-w-[1240px]'>{children}</div>
    </main>
  );
}
