import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const depositStatus = v.union(
  v.literal('pending'),
  v.literal('succeeded'),
  v.literal('declined'),
  v.literal('cancelled'),
  v.literal('expired'),
);

export const depositOutcome = v.union(
  v.literal('succeeded'),
  v.literal('declined'),
  v.literal('cancelled'),
  v.literal('expired'),
);

export const depositsTable = defineTable({
  // Ownership
  userId: v.id('users'),
  walletId: v.id('wallets'),
  assetId: v.id('walletAssets'),

  // Transaction identity
  requestKey: v.string(),
  reference: v.string(),
  providerReference: v.string(),

  // Sandbox payment configuration
  provider: v.literal('mock'),
  environment: v.literal('sandbox'),
  simulated: v.literal(true),

  paymentMethod: v.literal('card'),

  // Exact amount in US cents
  currency: v.literal('USD'),
  amountAtomic: v.string(),

  status: depositStatus,

  // Financial operations remain disabled
  settlementVerified: v.literal(false),
  ledgerCredited: v.literal(false),

  // Lifecycle timestamps
  createdAt: v.number(),
  updatedAt: v.number(),
  expiresAt: v.number(),
  resolvedAt: v.optional(v.number()),
})
  .index('by_reference', ['reference'])
  .index('by_user_request', ['userId', 'requestKey'])
  .index('by_user_created_at', ['userId', 'createdAt'])
  .index('by_user_status_expiry', ['userId', 'status', 'expiresAt'])
  .index('by_status_expiry', ['status', 'expiresAt']);
