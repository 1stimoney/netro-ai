import { defineTable } from 'convex/server';
import { v } from 'convex/values';

import { ledgerNormalSide } from './table';

export const ledgerTransactionKind = v.union(
  v.literal('posting'),
  v.literal('reversal'),
);

export const ledgerTransactionsTable = defineTable({
  assetId: v.id('walletAssets'),

  kind: ledgerTransactionKind,

  idempotencyKey: v.string(),
  sourceKey: v.string(),

  // Total debits, which must equal total credits.
  totalAtomic: v.string(),

  postingCount: v.number(),

  reversalOf: v.optional(v.id('ledgerTransactions')),

  createdAt: v.number(),
})
  .index('by_idempotency_key', ['idempotencyKey'])
  .index('by_source_key', ['sourceKey'])
  .index('by_asset', ['assetId'])
  .index('by_reversal_of', ['reversalOf']);

export const ledgerPostingsTable = defineTable({
  transactionId: v.id('ledgerTransactions'),

  accountId: v.id('ledgerAccounts'),
  assetId: v.id('walletAssets'),

  side: ledgerNormalSide,
  amountAtomic: v.string(),

  // Accounting balance snapshots.
  balanceBeforeAtomic: v.string(),
  balanceAfterAtomic: v.string(),

  createdAt: v.number(),
})
  .index('by_transaction', ['transactionId'])
  .index('by_account', ['accountId']);
