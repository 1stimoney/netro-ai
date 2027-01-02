import 'server-only';

import { SignJWT, importPKCS8 } from 'jose';

import { getCurrentSession } from './session-server';

/* ========================================
   NETRO AI — JWT CONFIGURATION
======================================== */

const ACCESS_TOKEN_LIFETIME = 5 * 60;

const JWT_AUDIENCE = 'netro-ai';
const JWT_KEY_ID = process.env.AUTH_JWT_KEY_ID ?? 'netro-dev-v1';

/* ========================================
   INTERNAL SESSION CLAIMS
======================================== */

interface SessionClaims {
  sessionId: string;

  expiresAt: number;

  user: {
    id: string;
  };
}

function isSessionClaims(value: unknown): value is SessionClaims {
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

  return typeof user.id === 'string';
}

/* ========================================
   ISSUE ACCESS TOKEN FROM VALID SESSION
======================================== */

export async function issueAccessToken() {
  const session = await getCurrentSession();

  if (!session) {
    return null;
  }

  if (!isSessionClaims(session)) {
    throw new Error('Invalid session response.');
  }

  const issuer = process.env.CONVEX_SITE_URL;

  const encodedPrivateKey = process.env.AUTH_JWT_PRIVATE_KEY_B64;

  if (!issuer || !encodedPrivateKey) {
    throw new Error('JWT signing is not configured.');
  }

  /* IMPORT PRIVATE RSA KEY */

  const privateKeyPem = Buffer.from(encodedPrivateKey, 'base64').toString(
    'utf8',
  );

  const privateKey = await importPKCS8(privateKeyPem, 'RS256');

  /* CALCULATE TOKEN LIFETIME */

  const now = Math.floor(Date.now() / 1000);

  const sessionExpiry = Math.floor(session.expiresAt / 1000);

  const expiresAt = Math.min(now + ACCESS_TOKEN_LIFETIME, sessionExpiry);

  if (expiresAt <= now + 5) {
    return null;
  }

  /* SIGN AUTHENTICATED ACCESS TOKEN */

  const token = await new SignJWT({
    sid: session.sessionId,
  })
    .setProtectedHeader({
      alg: 'RS256',
      typ: 'JWT',
      kid: JWT_KEY_ID,
    })
    .setIssuer(issuer)
    .setAudience(JWT_AUDIENCE)
    .setSubject(session.user.id)
    .setIssuedAt(now)
    .setExpirationTime(expiresAt)
    .sign(privateKey);

  return {
    token,

    expiresAt: expiresAt * 1000,
  };
}
