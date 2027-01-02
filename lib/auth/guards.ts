import 'server-only';

import { cache } from 'react';
import { redirect } from 'next/navigation';

import { getCurrentSession } from './session-server';

type AccountRole = 'investor' | 'admin' | 'super_admin';

interface AuthSession {
  sessionId: string;
  expiresAt: number;
  user: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    role: AccountRole;
    status: 'active';
    profileCompleted: boolean;
  };
}

type InvestorSession = AuthSession & {
  user: AuthSession['user'] & { role: 'investor' };
};

type AdminSession = AuthSession & {
  user: AuthSession['user'] & { role: 'admin' | 'super_admin' };
};

function isAuthSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object') return false;

  const session = value as Record<string, unknown>;

  if (
    typeof session.sessionId !== 'string' ||
    typeof session.expiresAt !== 'number' ||
    !Number.isFinite(session.expiresAt) ||
    !session.user ||
    typeof session.user !== 'object'
  ) {
    return false;
  }

  const user = session.user as Record<string, unknown>;

  return (
    typeof user.id === 'string' &&
    typeof user.email === 'string' &&
    (typeof user.firstName === 'string' || user.firstName === null) &&
    (typeof user.lastName === 'string' || user.lastName === null) &&
    (user.role === 'investor' ||
      user.role === 'admin' ||
      user.role === 'super_admin') &&
    user.status === 'active' &&
    typeof user.profileCompleted === 'boolean'
  );
}

/** Resolve any active account role from the server-validated HttpOnly session. */
export const getAuthSession = cache(
  async (): Promise<AuthSession | null> => {
    if (process.env.NODE_ENV !== 'development') {
      return null;
    }

    const session = await getCurrentSession();

    if (!session) return null;

    if (!isAuthSession(session)) {
      throw new Error('Invalid authenticated session response.');
    }

    if (Date.now() >= session.expiresAt) {
      return null;
    }

    return session;
  },
);

export const getInvestorSession = cache(
  async (): Promise<InvestorSession | null> => {
    const session = await getAuthSession();

    if (!session || session.user.role !== 'investor') {
      return null;
    }

    return session as InvestorSession;
  },
);

export const getAdminSession = cache(
  async (): Promise<AdminSession | null> => {
    const session = await getAuthSession();

    if (
      !session ||
      (session.user.role !== 'admin' && session.user.role !== 'super_admin')
    ) {
      return null;
    }

    return session as AdminSession;
  },
);

export async function requireInvestorSession() {
  const session = await getInvestorSession();

  if (!session) {
    const authenticated = await getAuthSession();

    if (
      authenticated?.user.role === 'admin' ||
      authenticated?.user.role === 'super_admin'
    ) {
      redirect('/admin/withdrawals');
    }

    redirect('/login');
  }

  return session;
}

export async function requireAdminSession() {
  const session = await getAdminSession();

  if (!session) {
    const authenticated = await getAuthSession();

    if (authenticated?.user.role === 'investor') {
      redirect('/dashboard');
    }

    redirect('/login');
  }

  return session;
}

export async function requireGuest() {
  const session = await getAuthSession();

  if (!session) return;

  if (session.user.role === 'investor') {
    redirect('/dashboard');
  }

  redirect('/admin/withdrawals');
}
