import { fetchAction } from 'convex/nextjs';

import { api } from '@/convex/_generated/api';

import type { Id } from '@/convex/_generated/dataModel';

import { issueAccessToken } from '@/lib/auth/jwt-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

function unavailable(status: number) {
  return new Response(null, {
    status,
    headers: privateHeaders,
  });
}

/* ========================================
   PRIVATE PROFILE PHOTO ENDPOINT
======================================== */

export async function GET(request: Request) {
  // Preserve our development-only restrictions.
  if (process.env.NODE_ENV !== 'development') {
    return unavailable(404);
  }

  const version = new URL(request.url).searchParams.get('v');

  if (!version || version.length > 128) {
    return unavailable(404);
  }

  try {
    const access = await issueAccessToken();

    if (!access) {
      return unavailable(401);
    }

    const bytes = await fetchAction(
      api.profile['photo_actions'].read,
      {
        version: version as Id<'_storage'>,
      },
      {
        token: access.token,
      },
    );

    if (!bytes) {
      return unavailable(404);
    }

    return new Response(bytes, {
      status: 200,

      headers: {
        ...privateHeaders,
        'Content-Type': 'image/jpeg',
      },
    });
  } catch {
    return unavailable(404);
  }
}
