import { internalMutation, type QueryCtx } from '../_generated/server';

import { ConvexError } from 'convex/values';

import { createAccountGroup, readAccountGroup } from './accounts';

export const DEVELOPMENT_ASSET = {
  assetKey: 'netro-test-v1',

  symbol: 'TEST',
  name: 'Netro development test units',

  networkKey: 'synthetic',
  assetReference: 'netro-test-v1',

  decimals: 6,
} as const;

export function isWalletProvisioningEnabled() {
  return (
    process.env.AUTH_SESSION_PREVIEW_ENABLED === 'true' &&
    process.env.WALLET_DEV_PROVISIONING_ENABLED === 'true'
  );
}

function fail(message: string): never {
  throw new ConvexError(message);
}

// Find and validate the configured synthetic asset.

export async function getDevelopmentAsset(ctx: QueryCtx) {
  const asset = DEVELOPMENT_ASSET;

  const byKey = await ctx.db
    .query('walletAssets')
    .withIndex('by_asset_key', (q) => q.eq('assetKey', asset.assetKey))
    .unique();

  const byNetwork = await ctx.db
    .query('walletAssets')
    .withIndex('by_network_reference', (q) =>
      q
        .eq('networkKey', asset.networkKey)
        .eq('assetReference', asset.assetReference),
    )
    .unique();

  if (!byKey && !byNetwork) {
    return null;
  }

  if (!byKey || !byNetwork || byKey._id !== byNetwork._id) {
    fail('Development asset identity is inconsistent.');
  }

  if (
    byKey.assetKey !== asset.assetKey ||
    byKey.symbol !== asset.symbol ||
    byKey.name !== asset.name ||
    byKey.networkKey !== asset.networkKey ||
    byKey.assetReference !== asset.assetReference ||
    byKey.decimals !== asset.decimals
  ) {
    fail('Development asset configuration is inconsistent.');
  }

  return byKey;
}

// Authorized development setup.
//
// Repeated execution never modifies an existing asset
// or resets its platform accounting balances.

export const initializeDevelopmentAsset = internalMutation({
  args: {},

  handler: async (ctx) => {
    if (!isWalletProvisioningEnabled()) {
      fail('Development wallet provisioning is disabled.');
    }

    const existing = await getDevelopmentAsset(ctx);

    if (existing) {
      const accounts = await readAccountGroup(ctx, existing._id);

      if (!accounts) {
        fail('Existing asset is missing its platform accounts.');
      }

      return {
        assetId: existing._id,
        status: existing.status,
        created: false,
      };
    }

    const now = Date.now();

    const assetId = await ctx.db.insert('walletAssets', {
      ...DEVELOPMENT_ASSET,

      status: 'enabled',

      createdAt: now,
      updatedAt: now,
    });

    // Create custody, receivable and payable accounts.
    await createAccountGroup(ctx, assetId);

    return {
      assetId,
      status: 'enabled' as const,
      created: true,
    };
  },
});
