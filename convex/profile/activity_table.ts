import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const profileActivityEventsTable = defineTable({
  userId: v.id('users'),
  actorUserId: v.id('users'),
  event: v.literal('profile_updated'),
  profileRevision: v.number(),
  createdAt: v.number(),
})
  .index('by_user_created_at', ['userId', 'createdAt'])
  .index('by_created_at', ['createdAt']);
