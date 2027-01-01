import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const walletStatus = v.union(
  v.literal('active'),
  v.literal('frozen'),
  v.literal('closed'),
);

export const walletAssetStatus = v.union(
  v.literal('enabled'),
  v.literal('disabled'),
);

export const ledgerAccountKind = v.union(
  // Investor liabilities.
  v.literal('investor_available'),
  v.literal('investor_pending'),
  v.literal('investor_reserved'),

  // Platform accounting accounts.
  v.literal('platform_custody'),
  v.literal('platform_settlement_receivable'),
  v.literal('platform_settlement_payable'),
);

export const ledgerNormalSide = v.union(
  v.literal('debit'),
  v.literal('credit'),
);

// Supported wallet assets.

export const walletAssetsTable = defineTable({
  assetKey: v.string(),

  symbol: v.string(),
  name: v.string(),

  networkKey: v.string(),
  assetReference: v.string(),

  decimals: v.number(),

  status: walletAssetStatus,

  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index('by_asset_key', ['assetKey'])
  .index('by_network_reference', ['networkKey', 'assetReference'])
  .index('by_status', ['status']);

// Investor-owned digital wallets.

export const walletsTable = defineTable({
  userId: v.id('users'),

  status: walletStatus,

  createdAt: v.number(),
  updatedAt: v.number(),

  frozenAt: v.optional(v.number()),
  closedAt: v.optional(v.number()),
})
  .index('by_user', ['userId'])
  .index('by_status', ['status']);

// Financial ledger accounts.

export const ledgerAccountsTable = defineTable({
  accountKey: v.string(),

  assetId: v.id('walletAssets'),

  // Investor accounts require a wallet ID.
  // Platform accounts do not have an investor owner.
  walletId: v.optional(v.id('wallets')),

  kind: ledgerAccountKind,
  normalSide: ledgerNormalSide,

  // Canonical non-negative integer string.
  balanceAtomic: v.string(),

  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index('by_account_key', ['accountKey'])
  .index('by_wallet', ['walletId'])
  .index('by_wallet_asset_kind', ['walletId', 'assetId', 'kind'])
  .index('by_asset_kind', ['assetId', 'kind']);
