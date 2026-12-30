import type { AuthConfig } from 'convex/server';

/* ========================================
   NETRO AI — CUSTOM JWT PROVIDER
======================================== */

const issuer = process.env.CONVEX_SITE_URL;

if (!issuer) {
  throw new Error('CONVEX_SITE_URL is not configured.');
}

export default {
  providers: [
    {
      type: 'customJwt',

      issuer,

      applicationID: 'netro-ai',

      algorithm: 'RS256',

      jwks: `${issuer}/.well-known/jwks.json`,
    },
  ],
} satisfies AuthConfig;
