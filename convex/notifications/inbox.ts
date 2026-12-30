import { query, mutation } from '../_generated/server';
import { ConvexError, v } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

/* ========================================
   NETRO AI — NOTIFICATION API POLICIES
======================================== */

const LIST_LIMIT = 50;
const UNREAD_COUNT_LIMIT = 100;
const MARK_READ_BATCH_SIZE = 100;

const filterValidator = v.union(
  v.literal('all'),
  v.literal('unread'),
  v.literal('security'),
  v.literal('platform'),
);

/* ========================================
   LIST AUTHORIZED NOTIFICATIONS
======================================== */

export const list = query({
  args: {
    filter: filterValidator,
  },

  handler: async (ctx, args) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const userId = identity.user._id;

    const filter = args.filter;

    const notifications =
      filter === 'unread'
        ? await ctx.db
            .query('notifications')
            .withIndex('by_user_read_at', (q) =>
              q.eq('userId', userId).eq('readAt', undefined),
            )
            .order('desc')
            .take(LIST_LIMIT + 1)
        : filter === 'security' || filter === 'platform'
          ? await ctx.db
              .query('notifications')
              .withIndex('by_user_category', (q) =>
                q.eq('userId', userId).eq('category', filter),
              )
              .order('desc')
              .take(LIST_LIMIT + 1)
          : await ctx.db
              .query('notifications')
              .withIndex('by_user', (q) => q.eq('userId', userId))
              .order('desc')
              .take(LIST_LIMIT + 1);

    return {
      hasMore: notifications.length > LIST_LIMIT,

      items: notifications.slice(0, LIST_LIMIT).map((notification) => ({
        id: notification._id,

        category: notification.category,

        title: notification.title,
        message: notification.message,

        createdAt: notification.createdAt,

        readAt: notification.readAt ?? null,
      })),
    };
  },
});

/* ========================================
   REACTIVE UNREAD NOTIFICATION COUNT
======================================== */

export const unreadCount = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const unread = await ctx.db
      .query('notifications')
      .withIndex('by_user_read_at', (q) =>
        q.eq('userId', identity.user._id).eq('readAt', undefined),
      )
      .take(UNREAD_COUNT_LIMIT + 1);

    return {
      count: Math.min(unread.length, UNREAD_COUNT_LIMIT),

      hasMore: unread.length > UNREAD_COUNT_LIMIT,
    };
  },
});

/* ========================================
   MARK INDIVIDUAL NOTIFICATION READ/UNREAD
======================================== */

export const setRead = mutation({
  args: {
    notificationId: v.id('notifications'),
    read: v.boolean(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    const notification = await ctx.db.get(args.notificationId);

    /* ENFORCE NOTIFICATION OWNERSHIP */

    if (!notification || notification.userId !== user._id) {
      throw new ConvexError('Notification unavailable.');
    }

    if (args.read) {
      if (notification.readAt === undefined) {
        await ctx.db.patch(notification._id, {
          readAt: Date.now(),
        });
      }
    } else {
      if (notification.readAt !== undefined) {
        await ctx.db.patch(notification._id, {
          readAt: undefined,
        });
      }
    }

    return { ok: true };
  },
});

/* ========================================
   MARK UNREAD NOTIFICATIONS AS READ
======================================== */

export const markAllRead = mutation({
  args: {},

  handler: async (ctx) => {
    const { user } = await requireInvestor(ctx);

    const unread = await ctx.db
      .query('notifications')
      .withIndex('by_user_read_at', (q) =>
        q.eq('userId', user._id).eq('readAt', undefined),
      )
      .take(MARK_READ_BATCH_SIZE + 1);

    const batch = unread.slice(0, MARK_READ_BATCH_SIZE);

    const now = Date.now();

    for (const notification of batch) {
      await ctx.db.patch(notification._id, {
        readAt: now,
      });
    }

    return {
      updated: batch.length,

      hasMore: unread.length > MARK_READ_BATCH_SIZE,
    };
  },
});
