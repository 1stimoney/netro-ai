import { defineTable } from 'convex/server';
import { v } from 'convex/values';

/* SIMULATED SETTLEMENT STATEMENTS */

export const mockSettlementStatementsTable = defineTable({
  settlementReference: v.string(),
  providerReference: v.string(),

  provider: v.literal('mock'),
  environment: v.literal('sandbox'),
  simulated: v.literal(true),

  currency: v.literal('USD'),

  amountAtomic: v.string(),
  feeAtomic: v.literal('0'),

  source: v.literal('manual_mock_statement'),

  recordedAt: v.number(),
})
  .index('by_settlement_reference', ['settlementReference'])
  .index('by_provider_reference', ['providerReference']);

/* RECONCILIATION RECORDS */

export const settlementReconciliationsTable = defineTable({
  depositId: v.id('deposits'),
  receiptId: v.id('mockPaymentReceipts'),
  verificationId: v.id('paymentVerifications'),
  statementId: v.id('mockSettlementStatements'),

  userId: v.id('users'),
  walletId: v.id('wallets'),
  assetId: v.id('walletAssets'),

  reference: v.string(),
  providerReference: v.string(),
  settlementReference: v.string(),

  provider: v.literal('mock'),
  environment: v.literal('sandbox'),
  simulated: v.literal(true),

  currency: v.literal('USD'),

  amountAtomic: v.string(),
  feeAtomic: v.literal('0'),

  status: v.literal('reconciled'),

  reconciliationVersion: v.literal(1),

  reconciledAt: v.number(),
})
  .index('by_deposit', ['depositId'])
  .index('by_verification', ['verificationId'])
  .index('by_statement', ['statementId'])
  .index('by_settlement_reference', ['settlementReference']);
