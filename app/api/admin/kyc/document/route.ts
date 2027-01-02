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

/** Same-origin, session-authenticated KYC evidence proxy for administrators. */
export async function GET(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return unavailable(404);
  }

  const url = new URL(request.url);
  const applicationId = url.searchParams.get('applicationId');
  const documentId = url.searchParams.get('documentId');

  if (
    !applicationId ||
    applicationId.length > 128 ||
    !documentId ||
    documentId.length > 128
  ) {
    return unavailable(404);
  }

  try {
    const access = await issueAccessToken();

    if (!access) {
      return unavailable(401);
    }

    const bytes = await fetchAction(
      api.kyc.document_actions.read,
      {
        applicationId: applicationId as Id<'kycApplications'>,
        documentId: documentId as Id<'kycDocuments'>,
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
