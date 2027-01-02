import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const flutterwaveDepositStatus = v.union(
  v.literal('pending'),
  v.literal('succeeded'),
  v.literal('failed'),
  v.literal('expired'),
  v.literal('review_required'),
);

export const flutterwaveDepositsTable = defineTable({
  userId: v.id('users'),
  walletId: v.id('wallets'),
  assetId: v.id('walletAssets'),
  requestKey: v.string(),
  txRef: v.string(),

  provider: v.literal('flutterwave'),
  environment: v.literal('sandbox'),
  simulated: v.literal(true),
  paymentMethod: v.literal('card'),
  currency: v.literal('USD'),
  amountAtomic: v.string(),

  status: flutterwaveDepositStatus,
  paymentVerified: v.boolean(),
  ledgerCredited: v.boolean(),

  providerTransactionId: v.optional(v.string()),
  flwRef: v.optional(v.string()),
  paidAmountAtomic: v.optional(v.string()),
  providerCreatedAt: v.optional(v.number()),
  ledgerTransactionId: v.optional(v.id('ledgerTransactions')),
  verifiedAt: v.optional(v.number()),
  creditedAt: v.optional(v.number()),

  failureReason: v.optional(v.string()),
  verificationSource: v.optional(
    v.union(
      v.literal('inline_callback'),
      v.literal('webhook'),
      v.literal('admin_recheck'),
    ),
  ),

  createdAt: v.number(),
  updatedAt: v.number(),
  expiresAt: v.number(),
})
  .index('by_tx_ref', ['txRef'])
  .index('by_user_request', ['userId', 'requestKey'])
  .index('by_user_created_at', ['userId', 'createdAt'])
  .index('by_user_status_expiry', ['userId', 'status', 'expiresAt'])
  .index('by_provider_transaction_id', ['providerTransactionId'])
  .index('by_created_at', ['createdAt']);
