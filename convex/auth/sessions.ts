import { internalMutation, type MutationCtx } from '../_generated/server';

import type { Id } from '../_generated/dataModel';

import { v } from 'convex/values';

import { isAuthEmailAllowed } from './policy';

import { recordSessionNotifications } from '../notifications/events';
/* ========================================
   NETRO AI — SESSION CONFIGURATION
======================================== */

const SESSION_VALIDITY_MS = 24 * 60 * 60 * 1000;

function isValidTokenHash(value: string) {
  return /^[a-f0-9]{64}$/.test(value);
}

/* ========================================
   CREATE AUTHENTICATED SESSION
======================================== */

export async function createSession(
  ctx: MutationCtx,
  userId: Id<'users'>,
  tokenHash: string,
  now: number,
) {
  if (!isValidTokenHash(tokenHash)) {
    throw new Error('Invalid session digest.');
  }

  const expiresAt = now + SESSION_VALIDITY_MS;

  const existing = await ctx.db
    .query('sessions')
    .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
    .unique();

  if (existing) {
    throw new Error('Session credential collision.');
  }

  const sessionId = await ctx.db.insert('sessions', {
    userId,
    tokenHash,
    createdAt: now,
    expiresAt,
    lastActiveAt: now,
  });

  await ctx.db.patch(userId, {
    lastLoginAt: now,
    updatedAt: now,
  });

  await recordSessionNotifications(ctx, userId, sessionId, now);

  return {
    sessionId,
    expiresAt,
  };
}

/* ========================================
   VALIDATE SESSION
======================================== */

export const inspect = internalMutation({
  args: {
    tokenHash: v.string(),
  },

  handler: async (ctx, args) => {
    if (!isValidTokenHash(args.tokenHash)) {
      return null;
    }

    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', args.tokenHash))
      .unique();

    if (
      !session ||
      session.revokedAt !== undefined ||
      Date.now() >= session.expiresAt
    ) {
      return null;
    }

    const user = await ctx.db.get(session.userId);

    if (
      !user ||
      user.status !== 'active' ||
      (user.role !== 'investor' &&
        user.role !== 'admin' &&
        user.role !== 'super_admin')
    ) {
      return null;
    }

    // Development restriction.
    if (!isAuthEmailAllowed(user.email)) {
      return null;
    }

    return {
      sessionId: session._id,
      expiresAt: session.expiresAt,

      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName ?? null,
        lastName: user.lastName ?? null,
        role: user.role,
        status: user.status,
        profileCompleted: user.profileCompleted,
      },
    };
  },
});

/* ========================================
   REVOKE SESSION — LOGOUT
======================================== */

export const revoke = internalMutation({
  args: {
    tokenHash: v.string(),
  },

  returns: v.boolean(),

  handler: async (ctx, args) => {
    if (!isValidTokenHash(args.tokenHash)) {
      return false;
    }

    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', args.tokenHash))
      .unique();

    if (!session) {
      return false;
    }

    if (session.revokedAt !== undefined) {
      return true;
    }

    await ctx.db.patch(session._id, {
      revokedAt: Date.now(),
      revocationReason: 'logout',
    });

    return true;
  },
});
