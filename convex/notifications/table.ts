import { defineTable } from 'convex/server';
import { v } from 'convex/values';

/* ========================================
   NETRO AI — NOTIFICATION SCHEMA
======================================== */

export const notificationCategory = v.union(
  v.literal('security'),
  v.literal('platform'),
);

export const notificationsTable = defineTable({
  userId: v.id('users'),

  category: notificationCategory,

  title: v.string(),
  message: v.string(),

  eventKey: v.string(),

  createdAt: v.number(),

  readAt: v.optional(v.number()),
})
  .index('by_user', ['userId'])

  .index('by_user_category', ['userId', 'category'])

  .index('by_user_read_at', ['userId', 'readAt'])

  .index('by_user_event', ['userId', 'eventKey']);
