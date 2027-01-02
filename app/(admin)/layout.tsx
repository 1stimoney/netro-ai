import type { ReactNode } from 'react';

import { requireAdminSession } from '@/lib/auth/guards';

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAdminSession();

  return <main className='min-h-dvh bg-background px-4 py-8 sm:px-8'>{children}</main>;
}
