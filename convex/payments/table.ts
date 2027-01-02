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
  userId: v.id('users'),
  walletId: v.id('wallets'),
  assetId: v.id('walletAssets'),

  requestKey: v.string(),
  reference: v.string(),
  providerReference: v.string(),

  provider: v.literal('mock'),
  environment: v.literal('sandbox'),
  simulated: v.literal(true),
  paymentMethod: v.literal('card'),

  currency: v.literal('USD'),
  amountAtomic: v.string(),

  status: depositStatus,

  // Real settlement is never verified in mock mode.
  settlementVerified: v.literal(false),

  // Simulated ledger credit.
  ledgerCredited: v.boolean(),
  ledgerTransactionId: v.optional(v.id('ledgerTransactions')),
  creditedAt: v.optional(v.number()),

  createdAt: v.number(),
  updatedAt: v.number(),
  expiresAt: v.number(),
  resolvedAt: v.optional(v.number()),
})
  .index('by_reference', ['reference'])
  .index('by_user_request', ['userId', 'requestKey'])
  .index('by_user_created_at', ['userId', 'createdAt'])
  .index('by_user_status_expiry', ['userId', 'status', 'expiresAt'])
  .index('by_status_expiry', ['status', 'expiresAt'])
  .index('by_created_at', ['createdAt']);

export const mockPaymentReceiptsTable = defineTable({
  depositId: v.id('deposits'),

  userId: v.id('users'),
  walletId: v.id('wallets'),
  assetId: v.id('walletAssets'),

  reference: v.string(),
  providerReference: v.string(),

  provider: v.literal('mock'),
  environment: v.literal('sandbox'),
  simulated: v.literal(true),

  currency: v.literal('USD'),
  amountAtomic: v.string(),

  outcome: depositOutcome,

  resolvedAt: v.number(),
})
  .index('by_deposit', ['depositId'])
  .index('by_provider_reference', ['providerReference']);

export const paymentVerificationsTable = defineTable({
  depositId: v.id('deposits'),
  receiptId: v.id('mockPaymentReceipts'),

  userId: v.id('users'),
  walletId: v.id('wallets'),
  assetId: v.id('walletAssets'),

  reference: v.string(),
  providerReference: v.string(),

  provider: v.literal('mock'),
  environment: v.literal('sandbox'),
  simulated: v.literal(true),

  currency: v.literal('USD'),
  amountAtomic: v.string(),

  outcome: depositOutcome,

  verificationMethod: v.literal('mock_receipt_match'),
  verificationVersion: v.literal(1),

  resolvedAt: v.number(),
  verifiedAt: v.number(),
})
  .index('by_deposit', ['depositId'])
  .index('by_receipt', ['receiptId'])
  .index('by_provider_reference', ['providerReference']);
