import { NextRequest, NextResponse } from 'next/server';

import {
  authBridge,
  generateSessionToken,
  hashSessionToken,
  isSessionToken,
  getCurrentSession,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
} from '@/lib/auth/session-server';

export const runtime = 'nodejs';

/* ========================================
   PRIVATE RESPONSE HELPER
======================================== */

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,

    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

/* ========================================
   AUTHENTICATION ROUTE
======================================== */

export async function POST(request: NextRequest) {
  /* DEVELOPMENT RESTRICTION */

  if (process.env.NODE_ENV !== 'development') {
    return reply({ ok: false, reason: 'unavailable' }, 404);
  }

  /* SAME-ORIGIN / CSRF PROTECTION */

  const expectedOrigin = process.env.AUTH_APP_ORIGIN;

  const origin = request.headers.get('origin');

  if (!expectedOrigin || origin !== expectedOrigin) {
    return reply({ ok: false, reason: 'forbidden' }, 403);
  }

  if (
    !request.headers
      .get('content-type')
      ?.toLowerCase()
      .startsWith('application/json')
  ) {
    return reply({ ok: false, reason: 'invalid_content_type' }, 415);
  }

  try {
    const input: unknown = await request.json();

    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return reply({ ok: false, reason: 'invalid_input' }, 400);
    }

    const body = input as Record<string, unknown>;

    /* ====================================
       REQUEST VERIFICATION CODE
    ==================================== */

    if (body.operation === 'request') {
      if (
        typeof body.email !== 'string' ||
        body.email.length > 254 ||
        (body.purpose !== 'register' && body.purpose !== 'login')
      ) {
        return reply({ ok: false, reason: 'invalid_input' }, 400);
      }

      const result = await authBridge({
        operation: 'request',

        email: body.email,

        purpose: body.purpose,
      });

      if (body.purpose === 'register' && body.developmentConsent !== true) {
        return reply(
          {
            ok: false,
            reason: 'consent_required',
          },
          400,
        );
      }

      return reply({
        ok: result.ok === true,

        challengeId: result.challengeId,

        expiresAt: result.expiresAt,

        resendAvailableAt: result.resendAvailableAt,

        reason: result.reason,

        retryAt: result.retryAt,
      });
    }

    /* ====================================
       VERIFY OTP AND SET SESSION COOKIE
    ==================================== */

    if (body.operation === 'verify') {
      if (
        typeof body.email !== 'string' ||
        body.email.length > 254 ||
        (body.purpose !== 'register' && body.purpose !== 'login') ||
        typeof body.challengeId !== 'string' ||
        body.challengeId.length > 64 ||
        typeof body.code !== 'string' ||
        !/^\d{6}$/.test(body.code)
      ) {
        return reply({ ok: false, reason: 'invalid_input' }, 400);
      }

      if (body.purpose === 'register' && body.developmentConsent !== true) {
        return reply(
          {
            ok: false,
            reason: 'consent_required',
          },
          400,
        );
      }

      // Raw token remains inside Next.js.
      const token = generateSessionToken();

      const tokenHash = hashSessionToken(token);

      const result = await authBridge({
        operation: 'verify',

        email: body.email,
        purpose: body.purpose,

        challengeId: body.challengeId,
        code: body.code,

        sessionTokenHash: tokenHash,

        developmentConsent: body.developmentConsent === true,
      });

      /* REJECT FAILED VERIFICATION */

      if (result.ok !== true) {
        return reply({
          ok: false,
          reason: result.reason,
          retryAt: result.retryAt,
        });
      }

      /* VALIDATE SESSION EXPIRATION */

      if (
        typeof result.expiresAt !== 'number' ||
        !Number.isFinite(result.expiresAt) ||
        result.expiresAt <= Date.now()
      ) {
        throw new Error('Invalid session expiration.');
      }

      /* VALIDATE THE AUTHENTICATED ACCOUNT ROLE */

      if (
        result.role !== 'investor' &&
        result.role !== 'admin' &&
        result.role !== 'super_admin'
      ) {
        throw new Error('Invalid authenticated account role.');
      }

      /* CREATE AUTHENTICATION RESPONSE */

      const response = reply({
        ok: true,

        accountCreated: result.accountCreated === true,
        role: result.role,
      });

      /* SECURE BROWSER COOKIE */

      response.cookies.set(SESSION_COOKIE_NAME, token, {
        ...SESSION_COOKIE_OPTIONS,

        expires: new Date(result.expiresAt),
      });

      return response;
    }

    /* ====================================
       CHECK CURRENT SESSION
    ==================================== */

    if (body.operation === 'current') {
      const session = await getCurrentSession();

      return reply({
        ok: true,

        authenticated: session !== null,

        session,
      });
    }

    /* ====================================
       LOGOUT AND REVOKE SESSION
    ==================================== */

    if (body.operation === 'logout') {
      const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

      if (token && isSessionToken(token)) {
        const result = await authBridge({
          operation: 'logout',

          tokenHash: hashSessionToken(token),
        });

        if (result.ok !== true) {
          throw new Error('Session revocation failed.');
        }
      }

      const response = reply({
        ok: true,

        authenticated: false,
      });

      response.cookies.set(SESSION_COOKIE_NAME, '', {
        ...SESSION_COOKIE_OPTIONS,

        expires: new Date(0),

        maxAge: 0,
      });

      return response;
    }

    return reply({ ok: false, reason: 'invalid_operation' }, 400);
  } catch {
    return reply(
      {
        ok: false,
        reason: 'service_unavailable',
      },
      503,
    );
  }
}
