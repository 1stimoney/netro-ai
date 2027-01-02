import { defineTable } from 'convex/server';
import { v } from 'convex/values';

/**
 * Single global withdrawal policy record. The configured minimum is stored
 * in USD cents and can be changed only by an authenticated administrator.
 */
export const withdrawalSettingsTable = defineTable({
  key: v.literal('global'),
  minimumAmountAtomic: v.string(),
  updatedBy: v.id('users'),
  updatedAt: v.number(),
}).index('by_key', ['key']);
