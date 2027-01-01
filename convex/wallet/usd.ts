import {
  query,
  mutation,
  internalMutation,
  type QueryCtx,
} from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { getDevelopmentAsset, isWalletProvisioningEnabled } from './assets';

import { createAccountGroup, readAccountGroup } from './accounts';

import { parseAtomic } from './amounts';

/* USD SANDBOX CONFIGURATION */

export const USD_SANDBOX_ASSET = {
  assetKey: 'netro-fiat-usd-sandbox-v1',

  symbol: 'USD_TEST',
  name: 'US Dollar (simulated)',

  networkKey: 'fiat-sandbox',
  assetReference: 'USD',

  decimals: 2,
} as const;

export function isUsdSandboxEnabled() {
  return (
    isWalletProvisioningEnabled() &&
    process.env.WALLET_DEV_FIAT_ENABLED === 'true'
  );
}

function fail(message: string): never {
  throw new ConvexError(message);
}

/* RESOLVE USD ASSET */

export async function getUsdSandboxAsset(ctx: QueryCtx) {
  const config = USD_SANDBOX_ASSET;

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
    fail('USD sandbox asset identity is inconsistent.');
  }

  if (
    byKey.assetKey !== config.assetKey ||
    byKey.symbol !== config.symbol ||
    byKey.name !== config.name ||
    byKey.networkKey !== config.networkKey ||
    byKey.assetReference !== config.assetReference ||
    byKey.decimals !== config.decimals
  ) {
    fail('USD sandbox asset configuration is invalid.');
  }

  return byKey;
}

/* INITIALIZE USD ASSET */

export const initializeSandboxAsset = internalMutation({
  args: {},

  handler: async (ctx) => {
    if (!isUsdSandboxEnabled()) {
      fail('USD sandbox provisioning is disabled.');
    }

    const existing = await getUsdSandboxAsset(ctx);

    if (existing) {
      const accounts = await readAccountGroup(ctx, existing._id);

      if (!accounts) {
        fail('USD platform accounts are missing.');
      }

      return {
        assetId: existing._id,
        created: false,
        status: existing.status,
      };
    }

    const now = Date.now();

    const assetId = await ctx.db.insert('walletAssets', {
      ...USD_SANDBOX_ASSET,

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

/* WALLET HELPERS */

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

async function getBaseAssetForProvisioning(ctx: QueryCtx) {
  const asset = await getDevelopmentAsset(ctx);

  if (!asset || asset.status !== 'enabled') {
    return null;
  }

  const accounts = await readAccountGroup(ctx, asset._id);

  return accounts ? asset : null;
}

async function readUsdAccounts(
  ctx: QueryCtx,
  assetId: Id<'walletAssets'>,
  wallet: Doc<'wallets'>,
) {
  const accounts = await readAccountGroup(ctx, assetId, wallet._id);

  const preparedAt = wallet.usdSandboxPreparedAt;

  if (preparedAt !== undefined) {
    if (!Number.isFinite(preparedAt) || preparedAt <= 0 || !accounts) {
      fail('Previously provisioned USD accounts are invalid.');
    }
  } else if (accounts) {
    fail('USD provisioning marker is missing.');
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
    fail('USD accounting records are incomplete.');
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

/* CURRENT USD WALLET */

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const { user } = identity;

    const wallet = await getWallet(ctx, user._id);
    const asset = await getUsdSandboxAsset(ctx);

    const provisioningEnabled = isUsdSandboxEnabled();

    const base = {
      developmentOnly: true as const,
      simulated: true as const,

      currency: 'USD' as const,

      provisioningEnabled,
      financialOperationsEnabled: false as const,

      walletStatus: wallet?.status ?? null,
      walletCreatedAt: wallet?.createdAt ?? null,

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
      if (wallet?.usdSandboxPreparedAt !== undefined) {
        fail('Previously provisioned USD asset is missing.');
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
      fail('USD platform accounts are missing.');
    }

    const accounts = wallet
      ? await readUsdAccounts(ctx, asset._id, wallet)
      : null;

    if (!accounts) {
      const walletEligible = wallet
        ? wallet.status === 'active'
        : Boolean(await getBaseAssetForProvisioning(ctx));

      return {
        ...base,

        status: 'not_provisioned' as const,

        canProvision:
          provisioningEnabled &&
          hasVerifiedEmail(user) &&
          asset.status === 'enabled' &&
          walletEligible,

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

/* PREPARE USD WALLET */

export const prepare = mutation({
  args: {},

  handler: async (ctx) => {
    const { user } = await requireInvestor(ctx);

    if (!isUsdSandboxEnabled()) {
      fail('USD sandbox provisioning is disabled.');
    }

    if (!hasVerifiedEmail(user)) {
      fail('A verified email address is required.');
    }

    const asset = await getUsdSandboxAsset(ctx);

    if (!asset || asset.status !== 'enabled') {
      fail('USD sandbox asset is unavailable.');
    }

    const platformAccounts = await readAccountGroup(ctx, asset._id);

    if (!platformAccounts) {
      fail('USD platform accounts are unavailable.');
    }

    const wallet = await getWallet(ctx, user._id);

    if (wallet && wallet.status !== 'active') {
      fail('The investor wallet is restricted.');
    }

    if (wallet) {
      const existing = await readUsdAccounts(ctx, asset._id, wallet);

      if (existing) {
        return {
          ok: true as const,
          walletId: wallet._id,
          created: false,
          currency: 'USD' as const,
          simulated: true as const,
        };
      }
    }

    let walletId: Id<'wallets'>;

    const now = Date.now();

    if (wallet) {
      walletId = wallet._id;
    } else {
      // Preserve compatibility with the original
      // development wallet service.

      const baseAsset = await getBaseAssetForProvisioning(ctx);

      if (!baseAsset) {
        fail('Base development asset is unavailable.');
      }

      walletId = await ctx.db.insert('wallets', {
        userId: user._id,

        status: 'active',

        createdAt: now,
        updatedAt: now,
      });

      await createAccountGroup(ctx, baseAsset._id, walletId);
    }

    // Create new USD accounts only.
    // Never modify existing TEST or NGN balances.

    await createAccountGroup(ctx, asset._id, walletId);

    await ctx.db.patch(walletId, {
      usdSandboxPreparedAt: now,
      updatedAt: now,
    });

    return {
      ok: true as const,
      walletId,
      created: true,
      currency: 'USD' as const,
      simulated: true as const,
    };
  },
});
