import 'server-only';

import { randomBytes, createHash } from 'node:crypto';

import { cookies } from 'next/headers';

/* ========================================
   SESSION COOKIE CONFIGURATION
======================================== */

export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === 'production'
    ? '__Host-netro_session'
    : 'netro_session';

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,

  secure: process.env.NODE_ENV === 'production',

  sameSite: 'strict' as const,

  path: '/',
};

/* ========================================
   GENERATE SESSION TOKEN
======================================== */

export function generateSessionToken() {
  return randomBytes(32).toString('hex');
}

/* ========================================
   HASH SESSION TOKEN
======================================== */

export function hashSessionToken(token: string) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/* ========================================
   VALIDATE TOKEN FORMAT
======================================== */

export function isSessionToken(token: string) {
  return /^[a-f0-9]{64}$/.test(token);
}

/* ========================================
   SERVER-TO-SERVER AUTHENTICATION
======================================== */

export async function authBridge(
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const siteUrl = process.env.CONVEX_SITE_URL;

  const secret = process.env.AUTH_BRIDGE_SECRET;

  if (!siteUrl || !secret || !/^[a-f0-9]{64}$/.test(secret)) {
    throw new Error('Authentication gateway is not configured.');
  }

  const url = new URL('/auth/session', siteUrl);

  if (url.protocol !== 'https:') {
    throw new Error('Authentication gateway requires HTTPS.');
  }

  const response = await fetch(url, {
    method: 'POST',

    headers: {
      'Content-Type': 'application/json',

      'x-netro-bridge': secret,
    },

    body: JSON.stringify(body),

    cache: 'no-store',

    redirect: 'error',
  });

  if (!response.ok) {
    throw new Error('Authentication gateway request failed.');
  }

  const result: unknown = await response.json();

  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new Error('Invalid authentication gateway response.');
  }

  return result as Record<string, unknown>;
}

/* ========================================
   READ CURRENT SESSION
======================================== */

export async function getCurrentSession() {
  const cookieStore = await cookies();

  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token || !isSessionToken(token)) {
    return null;
  }

  const result = await authBridge({
    operation: 'current',

    tokenHash: hashSessionToken(token),
  });

  if (result.ok !== true) {
    throw new Error('Session validation failed.');
  }

  return result.session ?? null;
}
