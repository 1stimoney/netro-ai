import { query, internalMutation } from '../_generated/server';

import { v } from 'convex/values';

import { getInvestorIdentity } from '../auth/identity';

import { calculateProfileCompletion } from './completion_policy';

/* ========================================
   AUTHENTICATED PROFILE COMPLETION
======================================== */

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const { user } = identity;

    const record = await ctx.db
      .query('personalDetails')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .unique();

    return calculateProfileCompletion(
      user,
      record?.details ?? null,
      Date.now(),
    );
  },
});

/* ========================================
   EXISTING INVESTOR MIGRATION
======================================== */

export const backfill = internalMutation({
  args: {
    cursor: v.union(v.string(), v.null()),
  },

  handler: async (ctx, args) => {
    const now = Date.now();

    const result = await ctx.db
      .query('users')
      .withIndex('by_role', (q) => q.eq('role', 'investor'))
      .paginate({
        cursor: args.cursor,
        numItems: 50,
      });

    let updated = 0;

    for (const user of result.page) {
      const record = await ctx.db
        .query('personalDetails')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .unique();

      const completion = calculateProfileCompletion(
        user,
        record?.details ?? null,
        now,
      );

      if (user.profileCompleted !== completion.completed) {
        await ctx.db.patch(user._id, {
          profileCompleted: completion.completed,

          updatedAt: now,
        });

        updated += 1;
      }
    }

    return {
      inspected: result.page.length,
      updated,

      isDone: result.isDone,

      continueCursor: result.isDone ? null : result.continueCursor,
    };
  },
});
