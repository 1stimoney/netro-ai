import { query, type QueryCtx, type MutationCtx } from '../_generated/server';

import { ConvexError } from 'convex/values';

import { isAuthEmailAllowed } from './policy';
/* ========================================
   NETRO AI — AUTHORIZATION CONTEXT
======================================== */

type AuthorizationCtx = QueryCtx | MutationCtx;

/* ========================================
   RESOLVE AUTHENTICATED ADMINISTRATOR
======================================== */

export async function getAdminIdentity(ctx: AuthorizationCtx) {
  if (process.env.AUTH_SESSION_PREVIEW_ENABLED !== 'true') {
    return null;
  }

  const identity = await ctx.auth.getUserIdentity();

  if (!identity || identity.issuer !== process.env.CONVEX_SITE_URL) {
    return null;
  }

  const sessionClaim = identity['sid'];

  if (typeof sessionClaim !== 'string') {
    return null;
  }

  const userId = ctx.db.normalizeId('users', identity.subject);
  const sessionId = ctx.db.normalizeId('sessions', sessionClaim);

  if (!userId || !sessionId) {
    return null;
  }

  const session = await ctx.db.get(sessionId);

  if (
    !session ||
    session.userId !== userId ||
    session.revokedAt !== undefined ||
    Date.now() >= session.expiresAt
  ) {
    return null;
  }

  const user = await ctx.db.get(userId);

  if (
    !user ||
    user.status !== 'active' ||
    (user.role !== 'admin' && user.role !== 'super_admin')
  ) {
    return null;
  }

  if (!isAuthEmailAllowed(user.email)) {
    return null;
  }

  return { user, session };
}

export async function requireAdmin(ctx: AuthorizationCtx) {
  const result = await getAdminIdentity(ctx);

  if (!result) {
    throw new ConvexError({
      code: 'FORBIDDEN',
      message: 'An authorized administrator session is required.',
    });
  }

  return result;
}

/* ========================================
   RESOLVE AUTHENTICATED INVESTOR
======================================== */

export async function getInvestorIdentity(ctx: AuthorizationCtx) {
  /* DEVELOPMENT RESTRICTION */

  if (process.env.AUTH_SESSION_PREVIEW_ENABLED !== 'true') {
    return null;
  }

  /* READ CONVEX-VERIFIED JWT IDENTITY */

  const identity = await ctx.auth.getUserIdentity();

  if (!identity) {
    return null;
  }

  /* VERIFY ISSUER */

  if (identity.issuer !== process.env.CONVEX_SITE_URL) {
    return null;
  }

  /* EXTRACT SESSION CLAIM */

  const sessionClaim = identity['sid'];

  if (typeof sessionClaim !== 'string') {
    return null;
  }

  /* NORMALIZE CONVEX DOCUMENT IDS */

  const userId = ctx.db.normalizeId('users', identity.subject);

  const sessionId = ctx.db.normalizeId('sessions', sessionClaim);

  if (!userId || !sessionId) {
    return null;
  }

  /* VALIDATE DATABASE SESSION */

  const session = await ctx.db.get(sessionId);

  if (
    !session ||
    session.userId !== userId ||
    session.revokedAt !== undefined ||
    Date.now() >= session.expiresAt
  ) {
    return null;
  }

  /* VALIDATE ACCOUNT STATUS */

  const user = await ctx.db.get(userId);

  if (!user || user.status !== 'active' || user.role !== 'investor') {
    return null;
  }

  /* KEEP AUTHENTICATION TEST-ONLY */

  if (!isAuthEmailAllowed(user.email)) {
    return null;
  }

  return {
    user,
    session,
  };
}

/* ========================================
   REQUIRE AN AUTHORIZED INVESTOR
======================================== */

export async function requireInvestor(ctx: AuthorizationCtx) {
  const result = await getInvestorIdentity(ctx);

  if (!result) {
    throw new ConvexError({
      code: 'UNAUTHENTICATED',

      message: 'A valid investor session is required.',
    });
  }

  return result;
}

/* ========================================
   CURRENT INVESTOR QUERY
======================================== */

export const current = query({
  args: {},

  handler: async (ctx) => {
    const result = await getInvestorIdentity(ctx);

    if (!result) {
      return null;
    }

    const { user, session } = result;

    /* RETURN SAFE ACCOUNT INFORMATION */

    return {
      id: user._id,

      email: user.email,

      firstName: user.firstName ?? null,
      lastName: user.lastName ?? null,

      role: user.role,
      status: user.status,

      profileCompleted: user.profileCompleted,

      emailVerified: user.emailVerifiedAt > 0,

      createdAt: user.createdAt,

      sessionExpiresAt: session.expiresAt,
    };
  },
});
