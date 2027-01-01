import {
  query,
  mutation,
  internalMutation,
  type QueryCtx,
} from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { createAccountGroup, readAccountGroup } from './accounts';

import { isWalletProvisioningEnabled } from './assets';

import { parseAtomic } from './amounts';

/* ========================================
   SANDBOX FIAT CONFIGURATION
======================================== */

export const FIAT_SANDBOX_ASSET = {
  assetKey: 'netro-fiat-ngn-sandbox-v1',

  symbol: 'NGN_TEST',
  name: 'Nigerian naira (simulated)',

  networkKey: 'fiat-sandbox',
  assetReference: 'NGN',

  decimals: 2,
} as const;

export function isFiatSandboxEnabled() {
  return (
    isWalletProvisioningEnabled() &&
    process.env.WALLET_DEV_FIAT_ENABLED === 'true'
  );
}

function fail(message: string): never {
  throw new ConvexError(message);
}

/* ========================================
   RESOLVE SANDBOX FIAT ASSET
======================================== */

export async function getFiatSandboxAsset(ctx: QueryCtx) {
  const config = FIAT_SANDBOX_ASSET;

  const byKey = await ctx.db
    .query('walletAssets')
    .withIndex('by_asset_key', (q) => q.eq('assetKey', config.assetKey))
    .unique();

  const byReference = await ctx.db
    .query('walletAssets')
    .withIndex('by_network_reference', (q) =>
      q
        .eq('networkKey', config.networkKey)
        .eq('assetReference', config.assetReference),
    )
    .unique();

  if (!byKey && !byReference) {
    return null;
  }

  if (!byKey || !byReference || byKey._id !== byReference._id) {
    fail('Sandbox fiat asset identity is inconsistent.');
  }

  if (
    byKey.assetKey !== config.assetKey ||
    byKey.symbol !== config.symbol ||
    byKey.name !== config.name ||
    byKey.networkKey !== config.networkKey ||
    byKey.assetReference !== config.assetReference ||
    byKey.decimals !== config.decimals
  ) {
    fail('Sandbox fiat asset configuration is invalid.');
  }

  return byKey;
}

/* ========================================
   INITIALIZE SANDBOX ASSET
======================================== */

export const initializeSandboxAsset = internalMutation({
  args: {},

  handler: async (ctx) => {
    if (!isFiatSandboxEnabled()) {
      fail('Sandbox fiat provisioning is disabled.');
    }

    const existing = await getFiatSandboxAsset(ctx);

    if (existing) {
      const accounts = await readAccountGroup(ctx, existing._id);

      if (!accounts) {
        fail('Sandbox platform accounts are missing.');
      }

      return {
        assetId: existing._id,
        created: false,
        status: existing.status,
      };
    }

    const now = Date.now();

    const assetId = await ctx.db.insert('walletAssets', {
      ...FIAT_SANDBOX_ASSET,

      status: 'enabled',

      createdAt: now,
      updatedAt: now,
    });

    await createAccountGroup(ctx, assetId);

    return {
      assetId,
      created: true,
      status: 'enabled' as const,
    };
  },
});

/* ========================================
   INVESTOR WALLET HELPERS
======================================== */

async function getWallet(ctx: QueryCtx, userId: Id<'users'>) {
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

async function readFiatAccounts(
  ctx: QueryCtx,
  assetId: Id<'walletAssets'>,
  wallet: Doc<'wallets'>,
) {
  const accounts = await readAccountGroup(ctx, assetId, wallet._id);

  const preparedAt = wallet.fiatSandboxPreparedAt;

  if (preparedAt !== undefined) {
    if (!Number.isFinite(preparedAt) || preparedAt <= 0 || !accounts) {
      fail('Previously provisioned fiat accounts are missing or invalid.');
    }
  } else if (accounts) {
    fail('Fiat account provisioning marker is missing.');
  }

  return accounts;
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
    fail('Fiat wallet accounting records are incomplete.');
  }

  const total =
    parseAtomic(available.balanceAtomic) +
    parseAtomic(pending.balanceAtomic) +
    parseAtomic(reserved.balanceAtomic);

  return {
    availableAtomic: available.balanceAtomic,
    pendingAtomic: pending.balanceAtomic,
    reservedAtomic: reserved.balanceAtomic,
    totalAtomic: total.toString(10),
  };
}

/* ========================================
   CURRENT FIAT WALLET
======================================== */

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const { user } = identity;

    const wallet = await getWallet(ctx, user._id);
    const asset = await getFiatSandboxAsset(ctx);

    const provisioningEnabled = isFiatSandboxEnabled();

    const base = {
      developmentOnly: true as const,
      simulated: true as const,

      currency: 'NGN' as const,

      provisioningEnabled,
      financialOperationsEnabled: false as const,

      walletStatus: wallet?.status ?? null,
      walletCreatedAt: wallet?.createdAt ?? null,

      requiresBaseWallet: !wallet,

      asset: asset
        ? {
            assetKey: asset.assetKey,

            symbol: asset.symbol,
            name: asset.name,

            networkKey: asset.networkKey,
            decimals: asset.decimals,

            status: asset.status,
          }
        : null,
    };

    if (!asset) {
      if (wallet?.fiatSandboxPreparedAt !== undefined) {
        fail('Previously provisioned fiat asset is missing.');
      }

      return {
        ...base,

        status: 'unavailable' as const,

        canProvision: false,
        balances: null,
      };
    }

    const platformAccounts = await readAccountGroup(ctx, asset._id);

    if (!platformAccounts) {
      fail('Sandbox platform accounts are unavailable.');
    }

    const accounts = wallet
      ? await readFiatAccounts(ctx, asset._id, wallet)
      : null;

    if (!accounts) {
      return {
        ...base,

        status: 'not_provisioned' as const,

        canProvision:
          provisioningEnabled &&
          hasVerifiedEmail(user) &&
          asset.status === 'enabled' &&
          wallet?.status === 'active',

        balances: null,
      };
    }

    return {
      ...base,

      status: 'ready' as const,

      canProvision: false,

      balances: summarizeBalances(accounts),
    };
  },
});

/* ========================================
   PREPARE INVESTOR FIAT ACCOUNTS
======================================== */

export const prepare = mutation({
  args: {},

  handler: async (ctx) => {
    const { user } = await requireInvestor(ctx);

    if (!isFiatSandboxEnabled()) {
      fail('Sandbox fiat provisioning is disabled.');
    }

    if (!hasVerifiedEmail(user)) {
      fail('A verified email address is required.');
    }

    const wallet = await getWallet(ctx, user._id);

    if (!wallet) {
      fail('Prepare your development wallet first.');
    }

    if (wallet.status !== 'active') {
      fail('The investor wallet is restricted.');
    }

    const asset = await getFiatSandboxAsset(ctx);

    if (!asset || asset.status !== 'enabled') {
      fail('The sandbox fiat asset is unavailable.');
    }

    const platformAccounts = await readAccountGroup(ctx, asset._id);

    if (!platformAccounts) {
      fail('Sandbox platform accounts are unavailable.');
    }

    const existing = await readFiatAccounts(ctx, asset._id, wallet);

    if (existing) {
      return {
        ok: true as const,

        walletId: wallet._id,

        created: false,
        currency: 'NGN' as const,
        simulated: true as const,
      };
    }

    await createAccountGroup(ctx, asset._id, wallet._id);

    const now = Date.now();

    await ctx.db.patch(wallet._id, {
      fiatSandboxPreparedAt: now,
      updatedAt: now,
    });

    return {
      ok: true as const,

      walletId: wallet._id,

      created: true,
      currency: 'NGN' as const,
      simulated: true as const,
    };
  },
});
