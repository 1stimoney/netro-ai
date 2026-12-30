import { internalMutation } from '../_generated/server';

import { v } from 'convex/values';

/* ========================================
   AUTHENTICATION RETENTION POLICIES
======================================== */

const CHALLENGE_RETENTION_MS = 24 * 60 * 60 * 1000;

const SESSION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const BATCH_SIZE = 100;

/* ========================================
   REMOVE EXPIRED AUTHENTICATION RECORDS
======================================== */

export const prune = internalMutation({
  args: {},

  returns: v.object({
    challengesDeleted: v.number(),
    rateLimitsDeleted: v.number(),
    sessionsDeleted: v.number(),
  }),

  handler: async (ctx) => {
    const now = Date.now();

    /* EXPIRED VERIFICATION CHALLENGES */

    const challenges = await ctx.db
      .query('emailVerifications')
      .withIndex('by_expires_at', (q) =>
        q.lt('expiresAt', now - CHALLENGE_RETENTION_MS),
      )
      .take(BATCH_SIZE);

    for (const challenge of challenges) {
      await ctx.db.delete(challenge._id);
    }

    /* EXPIRED RATE-LIMIT WINDOWS */

    const rateLimits = await ctx.db
      .query('authRateLimits')
      .withIndex('by_expires_at', (q) => q.lt('expiresAt', now))
      .take(BATCH_SIZE);

    for (const rateLimit of rateLimits) {
      await ctx.db.delete(rateLimit._id);
    }

    /* OLD EXPIRED SESSIONS */

    const sessions = await ctx.db
      .query('sessions')
      .withIndex('by_expires_at', (q) =>
        q.lt('expiresAt', now - SESSION_RETENTION_MS),
      )
      .take(BATCH_SIZE);

    for (const session of sessions) {
      await ctx.db.delete(session._id);
    }

    return {
      challengesDeleted: challenges.length,
      rateLimitsDeleted: rateLimits.length,
      sessionsDeleted: sessions.length,
    };
  },
});
