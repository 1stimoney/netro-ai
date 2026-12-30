import { NextRequest, NextResponse } from 'next/server';

import { issueAccessToken } from '@/lib/auth/jwt-server';

export const runtime = 'nodejs';

/* ========================================
   PRIVATE AUTHENTICATION RESPONSE
======================================== */

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,

    headers: {
      'Cache-Control': 'no-store',
      Pragma: 'no-cache',
    },
  });
}

/* ========================================
   ISSUE TEMPORARY ACCESS TOKEN
======================================== */

export async function POST(request: NextRequest) {
  /* DEVELOPMENT RESTRICTION */

  if (process.env.NODE_ENV !== 'development') {
    return reply(
      {
        ok: false,
        reason: 'unavailable',
      },
      404,
    );
  }

  /* SAME-ORIGIN VALIDATION */

  const expectedOrigin = process.env.AUTH_APP_ORIGIN;

  const origin = request.headers.get('origin');

  if (!expectedOrigin || origin !== expectedOrigin) {
    return reply(
      {
        ok: false,
        reason: 'forbidden',
      },
      403,
    );
  }

  try {
    const accessToken = await issueAccessToken();

    if (!accessToken) {
      return reply(
        {
          ok: false,
          reason: 'unauthenticated',
        },
        401,
      );
    }

    return reply({
      ok: true,

      token: accessToken.token,

      expiresAt: accessToken.expiresAt,
    });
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
