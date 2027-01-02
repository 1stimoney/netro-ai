import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const investmentCategory = v.union(
  v.literal('gpu_compute'),
  v.literal('ai_infrastructure'),
  v.literal('semiconductors'),
);

export const investmentFrequency = v.union(
  v.literal('daily'),
  v.literal('weekly'),
  v.literal('monthly'),
);

export const investmentProductStatus = v.union(
  v.literal('draft'),
  v.literal('active'),
  v.literal('paused'),
  v.literal('closed'),
  v.literal('archived'),
);

export const investmentPositionStatus = v.union(
  v.literal('active'),
  v.literal('completed'),
  v.literal('cancelled'),
);

export const investmentProductsTable = defineTable({
  slug: v.string(),
  name: v.string(),
  brand: v.string(),
  category: investmentCategory,
  description: v.string(),
  disclosure: v.string(),
  minimumInvestmentAtomic: v.string(),
  maximumInvestmentAtomic: v.string(),
  returnRateBps: v.number(),
  frequency: investmentFrequency,
  returnPeriods: v.optional(v.number()),
  offeringClosesAt: v.optional(v.number()),
  status: investmentProductStatus,
  createdBy: v.id('users'),
  updatedBy: v.id('users'),
  createdAt: v.number(),
  updatedAt: v.number(),
  publishedAt: v.optional(v.number()),
})
  .index('by_slug', ['slug'])
  .index('by_status', ['status'])
  .index('by_status_offering_closes_at', ['status', 'offeringClosesAt'])
  .index('by_created_at', ['createdAt']);

export const investmentsTable = defineTable({
  userId: v.id('users'),
  walletId: v.id('wallets'),
  assetId: v.id('walletAssets'),
  productId: v.id('investmentProducts'),
  requestKey: v.string(),

  productNameSnapshot: v.string(),
  productBrandSnapshot: v.string(),
  categorySnapshot: investmentCategory,

  principalAtomic: v.string(),
  returnRateBps: v.number(),
  frequency: investmentFrequency,
  returnPeriods: v.optional(v.number()),

  status: investmentPositionStatus,
  startedAt: v.number(),
  nextReturnAt: v.number(),
  maturityAt: v.optional(v.number()),
  lastReturnAt: v.optional(v.number()),

  totalReturnsAtomic: v.string(),
  returnCount: v.number(),

  principalLedgerTransactionId: v.optional(v.id('ledgerTransactions')),
  principalReturnLedgerTransactionId: v.optional(v.id('ledgerTransactions')),
  principalReturnedAt: v.optional(v.number()),
  maturedAt: v.optional(v.number()),

  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index('by_user_request_key', ['userId', 'requestKey'])
  .index('by_user_created_at', ['userId', 'createdAt'])
  .index('by_user_status', ['userId', 'status'])
  .index('by_user_principal_returned_at', ['userId', 'principalReturnedAt'])
  .index('by_principal_returned_at', ['principalReturnedAt'])
  .index('by_status_next_return_at', ['status', 'nextReturnAt'])
  .index('by_product', ['productId'])
  .index('by_created_at', ['createdAt']);

export const investmentReturnsTable = defineTable({
  investmentId: v.id('investments'),
  userId: v.id('users'),
  productId: v.id('investmentProducts'),

  periodKey: v.string(),
  periodStartAt: v.number(),
  periodEndAt: v.number(),

  principalAtomic: v.string(),
  returnRateBps: v.number(),
  frequency: investmentFrequency,
  returnAmountAtomic: v.string(),

  ledgerTransactionId: v.id('ledgerTransactions'),
  createdAt: v.number(),
})
  .index('by_investment_period', ['investmentId', 'periodEndAt'])
  .index('by_user_created_at', ['userId', 'createdAt'])
  .index('by_investment', ['investmentId'])
  .index('by_created_at', ['createdAt']);
