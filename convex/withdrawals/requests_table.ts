import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const withdrawalCryptoAsset = v.union(
  v.literal('USDT'),
  v.literal('BTC'),
);

export const withdrawalCryptoNetwork = v.union(
  v.literal('TRC20'),
  v.literal('BITCOIN'),
);

export const withdrawalRequestStatus = v.union(
  v.literal('pending'),
  v.literal('under_review'),
  v.literal('approved'),
  v.literal('processing'),
  v.literal('completed'),
  v.literal('rejected'),
  v.literal('failed'),
  v.literal('cancelled'),
);

export const withdrawalRequestEventType = v.union(
  v.literal('requested'),
  v.literal('review_started'),
  v.literal('approved'),
  v.literal('rejected'),
  v.literal('processing_started'),
  v.literal('returned_to_review'),
  v.literal('completed'),
  v.literal('failed'),
  v.literal('cancelled'),
);

export const withdrawalActorRole = v.union(
  v.literal('investor'),
  v.literal('admin'),
  v.literal('super_admin'),
);

export const withdrawalRequestsTable = defineTable({
  userId: v.id('users'),
  walletId: v.id('wallets'),
  assetId: v.id('walletAssets'),

  currency: v.literal('USD'),
  amountAtomic: v.string(),

  cryptoAsset: withdrawalCryptoAsset,
  network: withdrawalCryptoNetwork,
  destinationAddress: v.string(),

  status: withdrawalRequestStatus,
  requestKey: v.string(),

  reservationTransactionId: v.id('ledgerTransactions'),
  settlementTransactionId: v.optional(v.id('ledgerTransactions')),
  releaseTransactionId: v.optional(v.id('ledgerTransactions')),

  // Exact integer units: USDT TRC20 uses 6 decimals; BTC uses 8.
  payoutAmountAtomic: v.optional(v.string()),
  payoutDecimals: v.optional(v.number()),

  // USD per one crypto unit, stored at 8 decimal places.
  exchangeRateUsdAtomic: v.optional(v.string()),
  exchangeRateDecimals: v.optional(v.number()),

  transactionHash: v.optional(v.string()),

  adminReason: v.optional(v.string()),

  reviewedBy: v.optional(v.id('users')),
  reviewedAt: v.optional(v.number()),

  approvedBy: v.optional(v.id('users')),
  approvedAt: v.optional(v.number()),

  processingBy: v.optional(v.id('users')),
  processingAt: v.optional(v.number()),

  completedBy: v.optional(v.id('users')),
  completedAt: v.optional(v.number()),

  rejectedBy: v.optional(v.id('users')),
  rejectedAt: v.optional(v.number()),

  failedBy: v.optional(v.id('users')),
  failedAt: v.optional(v.number()),

  cancelledAt: v.optional(v.number()),

  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index('by_user_created_at', ['userId', 'createdAt'])
  .index('by_user_status', ['userId', 'status'])
  .index('by_user_request_key', ['userId', 'requestKey'])
  .index('by_status_created_at', ['status', 'createdAt'])
  .index('by_created_at', ['createdAt'])
  .index('by_transaction_hash', ['transactionHash']);

export const withdrawalRequestEventsTable = defineTable({
  withdrawalRequestId: v.id('withdrawalRequests'),
  userId: v.id('users'),
  actorUserId: v.id('users'),
  actorRole: withdrawalActorRole,

  event: withdrawalRequestEventType,
  fromStatus: v.optional(withdrawalRequestStatus),
  toStatus: withdrawalRequestStatus,

  reason: v.optional(v.string()),
  transactionHash: v.optional(v.string()),

  createdAt: v.number(),
})
  .index('by_withdrawal', ['withdrawalRequestId'])
  .index('by_user_created_at', ['userId', 'createdAt'])
  .index('by_actor_created_at', ['actorUserId', 'createdAt'])
  .index('by_created_at', ['createdAt']);
