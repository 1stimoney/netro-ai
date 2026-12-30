import 'server-only';

import { cache } from 'react';
import { redirect } from 'next/navigation';

import { getCurrentSession } from './session-server';

/* ========================================
   NETRO AI — AUTHENTICATION ROUTE GUARDS
======================================== */

interface InvestorSession {
  sessionId: string;
  expiresAt: number;

  user: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    role: 'investor';
    status: 'active';
    profileCompleted: boolean;
  };
}

/* ========================================
   VALIDATE SESSION RESPONSE
======================================== */

function isInvestorSession(value: unknown): value is InvestorSession {
  if (!value || typeof value !== 'object') {
    return false;
  }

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
    user.role === 'investor' &&
    user.status === 'active' &&
    typeof user.profileCompleted === 'boolean'
  );
}

/* ========================================
   RESOLVE CURRENT INVESTOR SESSION
======================================== */

export const getInvestorSession = cache(
  async (): Promise<InvestorSession | null> => {
    // Retain our development restriction.
    if (process.env.NODE_ENV !== 'development') {
      return null;
    }

    const session = await getCurrentSession();

    if (!session) {
      return null;
    }

    if (!isInvestorSession(session)) {
      throw new Error('Invalid investor session response.');
    }

    if (Date.now() >= session.expiresAt) {
      return null;
    }

    return session;
  },
);

/* ========================================
   REQUIRE AUTHENTICATED INVESTOR
======================================== */

export async function requireInvestorSession() {
  const session = await getInvestorSession();

  if (!session) {
    redirect('/login');
  }

  return session;
}

/* ========================================
   GUEST-ONLY ROUTE GUARD
======================================== */

export async function requireGuest() {
  const session = await getInvestorSession();

  if (session) {
    redirect('/dashboard');
  }
}
