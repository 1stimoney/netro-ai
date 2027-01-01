import { query, mutation, type QueryCtx } from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { createAccountGroup, readAccountGroup } from './accounts';

import { getDevelopmentAsset, isWalletProvisioningEnabled } from './assets';

import { parseAtomic } from './amounts';

function fail(message: string): never {
  throw new ConvexError(message);
}

async function getWalletByUser(ctx: QueryCtx, userId: Id<'users'>) {
  return await ctx.db
    .query('wallets')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .unique();
}

function hasVerifiedEmail(user: Doc<'users'>) {
  return (
    Number.isFinite(user.emailVerifiedAt) &&
    user.emailVerifiedAt > 0 &&
    user.emailVerifiedAt <= Date.now()
  );
}

function serializeAsset(asset: Doc<'walletAssets'>) {
  return {
    assetKey: asset.assetKey,

    symbol: asset.symbol,
    name: asset.name,

    networkKey: asset.networkKey,
    decimals: asset.decimals,

    status: asset.status,
  };
}

function summarizeBalances(accounts: Doc<'ledgerAccounts'>[]) {
  const available = accounts.find(
    (account) => account.kind === 'investor_available',
  );

  const pending = accounts.find(
    (account) => account.kind === 'investor_pending',
  );

  const reserved = accounts.find(
    (account) => account.kind === 'investor_reserved',
  );

  if (!available || !pending || !reserved) {
    fail('Investor accounting balances are incomplete.');
  }

  const total =
    parseAtomic(available.balanceAtomic) +
    parseAtomic(pending.balanceAtomic) +
    parseAtomic(reserved.balanceAtomic);

  return {
    availableAtomic: available.balanceAtomic,
    pendingAtomic: pending.balanceAtomic,
    reservedAtomic: reserved.balanceAtomic,

    // The aggregate may be larger than the per-account
    // amount limit. Preserve the complete integer string.
    totalAtomic: total.toString(10),
  };
}

// Authenticated wallet summary.
//
// Never expose another investor's balance,
// platform custody balances or ledger account IDs.

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const { user } = identity;

    const wallet = await getWalletByUser(ctx, user._id);

    const asset = await getDevelopmentAsset(ctx);

    const provisioningEnabled = isWalletProvisioningEnabled();

    const base = {
      developmentOnly: true as const,

      provisioningEnabled,

      // Financial services remain disabled.
      financialOperationsEnabled: false as const,

      walletStatus: wallet?.status ?? null,
      walletCreatedAt: wallet?.createdAt ?? null,

      asset: asset ? serializeAsset(asset) : null,
    };

    if (!asset) {
      return {
        ...base,

        status: 'unavailable' as const,

        canProvision: false,
        balances: null,
      };
    }

    if (!wallet) {
      const platformAccounts = await readAccountGroup(ctx, asset._id);

      return {
        ...base,

        status: 'not_provisioned' as const,

        canProvision:
          provisioningEnabled &&
          hasVerifiedEmail(user) &&
          asset.status === 'enabled' &&
          platformAccounts !== null,

        balances: null,
      };
    }

    const accounts = await readAccountGroup(ctx, asset._id, wallet._id);

    if (!accounts) {
      fail('Wallet accounting records are unavailable.');
    }

    return {
      ...base,

      status: 'ready' as const,

      canProvision: false,

      balances: summarizeBalances(accounts),
    };
  },
});

// Prepare an empty investor-owned wallet.

export const prepare = mutation({
  args: {},

  handler: async (ctx) => {
    const { user } = await requireInvestor(ctx);

    if (!isWalletProvisioningEnabled()) {
      fail('Development wallet provisioning is disabled.');
    }

    if (!hasVerifiedEmail(user)) {
      fail('A verified email address is required.');
    }

    const asset = await getDevelopmentAsset(ctx);

    if (!asset) {
      fail('The development wallet asset is unavailable.');
    }

    const existing = await getWalletByUser(ctx, user._id);

    if (existing) {
      const accounts = await readAccountGroup(ctx, asset._id, existing._id);

      if (!accounts) {
        fail('Existing wallet is missing its ledger accounts.');
      }

      // Return the existing wallet without changing
      // its status or any financial balances.

      return {
        ok: true as const,
        walletId: existing._id,
        created: false,
        walletStatus: existing.status,
      };
    }

    if (asset.status !== 'enabled') {
      fail('The development wallet asset is disabled.');
    }

    const platformAccounts = await readAccountGroup(ctx, asset._id);

    if (!platformAccounts) {
      fail('Platform accounting accounts are unavailable.');
    }

    const now = Date.now();

    const walletId = await ctx.db.insert('wallets', {
      userId: user._id,

      status: 'active',

      createdAt: now,
      updatedAt: now,
    });

    // Create the available, pending and reserved
    // accounting records with zero opening balances.

    await createAccountGroup(ctx, asset._id, walletId);

    return {
      ok: true as const,
      walletId,
      created: true,
      walletStatus: 'active' as const,
    };
  },
});
