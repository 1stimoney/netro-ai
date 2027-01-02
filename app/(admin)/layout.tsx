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
          <Link href='/admin/kyc' className='text-sm font-semibold tracking-tight'>
            Netro AI <span className='font-normal text-muted'>/ Admin</span>
          </Link>
          <p className='mt-1 text-[11px] text-muted'>{session.user.email}</p>
        </div>
        <div className='flex flex-wrap items-center gap-2 sm:gap-4'>
          <nav aria-label='Administrator workspace' className='flex items-center gap-1 rounded-full border border-border bg-white p-1'>
            <Link
              href='/admin/kyc'
              className='rounded-full px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface'>
              Identity verification
            </Link>
            <Link
              href='/admin/deposits'
              className='rounded-full px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface'>
              Deposits
            </Link>
            <Link
              href='/admin/withdrawals'
              className='rounded-full px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface'>
              Withdrawals
            </Link>
            <Link
              href='/admin/investments'
              className='rounded-full px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface'>
              Investments
            </Link>
            <Link
              href='/admin/activity'
              className='rounded-full px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface'>
              Activity
            </Link>
          </nav>
          <AdminTopbar />
        </div>
      </header>
      <div className='mx-auto w-full max-w-[1240px]'>{children}</div>
    </main>
  );
}
