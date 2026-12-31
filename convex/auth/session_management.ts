import { query, mutation, type QueryCtx } from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError, v } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from './identity';

import { recordSessionRevocationNotification } from '../notifications/events';

const LIST_LIMIT = 50;
const REVOCATION_LIMIT = 100;

function fail(message: string): never {
  throw new ConvexError(message);
}

// Return safe session information.
// Never expose session token hashes or credentials.

function serializeSession(session: Doc<'sessions'>) {
  return {
    id: session._id,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
  };
}

// Indexed query for active sessions.

function activeSessions(ctx: QueryCtx, userId: Id<'users'>, now: number) {
  return ctx.db
    .query('sessions')
    .withIndex('by_user_active_expiry', (q) =>
      q.eq('userId', userId).eq('revokedAt', undefined).gt('expiresAt', now),
    )
    .order('desc');
}

// List the authenticated investor's active sessions.

export const list = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) return null;

    const { user, session } = identity;
    const now = Date.now();

    const records = await activeSessions(ctx, user._id, now).take(
      LIST_LIMIT + 2,
    );

    const others = records.filter((record) => record._id !== session._id);

    return {
      emailVerified: user.emailVerifiedAt > 0,

      currentSession: serializeSession(session),

      otherSessions: others.slice(0, LIST_LIMIT).map(serializeSession),

      hasMore: others.length > LIST_LIMIT,
      checkedAt: now,
    };
  },
});

// Revoke one other session.

export const revokeSession = mutation({
  args: {
    sessionId: v.id('sessions'),
  },

  handler: async (ctx, args) => {
    const { user, session } = await requireInvestor(ctx);

    // Protect the session making this request.

    if (args.sessionId === session._id) {
      fail('Use the normal sign-out option to end your current session.');
    }

    const target = await ctx.db.get(args.sessionId);

    // The target must belong to the authenticated user.

    if (!target || target.userId !== user._id) {
      fail('The requested session is unavailable.');
    }

    const now = Date.now();

    // Safe, idempotent retry.

    if (target.revokedAt !== undefined || target.expiresAt <= now) {
      return {
        ok: true,
        revoked: false,
      } as const;
    }

    await ctx.db.patch(target._id, {
      revokedAt: now,
      revocationReason: 'security',
    });

    await recordSessionRevocationNotification(
      ctx,
      user._id,
      target._id,
      1,
      now,
    );

    return {
      ok: true,
      revoked: true,
    } as const;
  },
});

// Revoke other sessions in bounded batches.
// The current authenticated session is never included.

export const revokeOtherSessions = mutation({
  args: {},

  handler: async (ctx) => {
    const { user, session } = await requireInvestor(ctx);

    const now = Date.now();

    const records = await activeSessions(ctx, user._id, now).take(
      REVOCATION_LIMIT + 2,
    );

    const others = records.filter((record) => record._id !== session._id);

    const batch = others.slice(0, REVOCATION_LIMIT);

    for (const target of batch) {
      await ctx.db.patch(target._id, {
        revokedAt: now,
        revocationReason: 'logout_all',
      });
    }

    if (batch.length > 0) {
      await recordSessionRevocationNotification(
        ctx,
        user._id,
        batch[0]._id,
        batch.length,
        now,
      );
    }

    return {
      ok: true,
      revokedCount: batch.length,
      hasMore: others.length > REVOCATION_LIMIT,
    } as const;
  },
});
