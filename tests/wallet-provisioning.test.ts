/// <reference types="vite/client" />

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import { api, internal } from '../convex/_generated/api';

import { buildAccountKey } from '../convex/wallet/accounts';

import { postLedgerTransaction } from '../convex/wallet/ledger';

const modules = import.meta.glob([
  '../convex/**/*.{ts,js}',
  '!../convex/**/*.d.ts',
]);

const ISSUER = 'https://netro-test.example.invalid';

function createTest() {
  return convexTest(schema, modules);
}

type TestContext = ReturnType<typeof createTest>;

beforeEach(() => {
  vi.stubEnv('CONVEX_SITE_URL', ISSUER);

  vi.stubEnv('AUTH_SESSION_PREVIEW_ENABLED', 'true');

  vi.stubEnv('AUTH_REGISTRATION_MODE', 'multi_user_dev');

  vi.stubEnv('WALLET_DEV_PROVISIONING_ENABLED', 'true');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// Create an authenticated synthetic investor.
//
// This bypasses email delivery and JWT signing,
// but exercises the actual database authorization.

async function seedInvestor(
  t: TestContext,
  email: string,
  tokenCharacter: string,
) {
  const result = await t.run(async (ctx) => {
    const now = Date.now();

    const userId = await ctx.db.insert('users', {
      email,

      role: 'investor',
      status: 'active',

      emailVerifiedAt: now - 1000,
      profileCompleted: false,

      createdAt: now,
      updatedAt: now,
    });

    const sessionId = await ctx.db.insert('sessions', {
      userId,
      tokenHash: tokenCharacter.repeat(64),

      createdAt: now,
      lastActiveAt: now,
      expiresAt: now + 60 * 60 * 1000,
    });

    return {
      userId,
      sessionId,
    };
  });

  const client = t.withIdentity({
    issuer: ISSUER,
    subject: result.userId,
    sid: result.sessionId,
  });

  return {
    ...result,
    client,
  };
}

async function initializeAsset(t: TestContext) {
  return await t.mutation(
    internal.wallet.assets.initializeDevelopmentAsset,
    {},
  );
}

async function readDatabase(t: TestContext) {
  return await t.run(async (ctx) => {
    const assets = await ctx.db.query('walletAssets').collect();

    const wallets = await ctx.db.query('wallets').collect();

    const accounts = await ctx.db.query('ledgerAccounts').collect();

    const transactions = await ctx.db.query('ledgerTransactions').collect();

    const postings = await ctx.db.query('ledgerPostings').collect();

    return {
      assets,
      wallets,
      accounts,
      transactions,
      postings,
    };
  });
}

// Asset registry tests.

describe('Development asset initialization', () => {
  it('creates one synthetic asset and three platform accounts', async () => {
    const t = createTest();

    const result = await initializeAsset(t);

    expect(result.created).toBe(true);

    const state = await readDatabase(t);

    expect(state.assets).toHaveLength(1);
    expect(state.accounts).toHaveLength(3);
    expect(state.wallets).toHaveLength(0);

    expect(state.assets[0]).toMatchObject({
      assetKey: 'netro-test-v1',
      symbol: 'TEST',
      networkKey: 'synthetic',
      decimals: 6,
      status: 'enabled',
    });

    for (const account of state.accounts) {
      expect(account.walletId).toBeUndefined();
      expect(account.balanceAtomic).toBe('0');
      expect(account.assetId).toBe(result.assetId);

      expect(account.accountKey).toBe(
        buildAccountKey({
          assetId: account.assetId,
          kind: account.kind,
        }),
      );
    }

    expect(state.transactions).toHaveLength(0);
    expect(state.postings).toHaveLength(0);
  });

  it('does not duplicate assets or platform accounts', async () => {
    const t = createTest();

    const first = await initializeAsset(t);
    const before = await readDatabase(t);

    const retry = await initializeAsset(t);

    expect(retry).toMatchObject({
      assetId: first.assetId,
      created: false,
    });

    expect(await readDatabase(t)).toEqual(before);
  });

  it('preserves a disabled asset', async () => {
    const t = createTest();

    const result = await initializeAsset(t);

    await t.run(async (ctx) => {
      await ctx.db.patch(result.assetId, {
        status: 'disabled',
      });
    });

    expect(await initializeAsset(t)).toMatchObject({
      created: false,
      status: 'disabled',
    });
  });

  it('rejects initialization when provisioning is disabled', async () => {
    const t = createTest();

    vi.stubEnv('WALLET_DEV_PROVISIONING_ENABLED', 'false');

    await expect(initializeAsset(t)).rejects.toThrow();

    expect((await readDatabase(t)).assets).toHaveLength(0);
  });
});

// Investor wallet tests.

describe('Investor wallet provisioning', () => {
  it('denies anonymous wallet access', async () => {
    const t = createTest();

    await initializeAsset(t);

    expect(await t.query(api.wallet.provisioning.current, {})).toBeNull();

    await expect(
      t.mutation(api.wallet.provisioning.prepare, {}),
    ).rejects.toThrow();
  });

  it('requires an initialized development asset', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    expect(
      await investor.client.query(api.wallet.provisioning.current, {}),
    ).toMatchObject({
      status: 'unavailable',
      canProvision: false,
      balances: null,
    });

    await expect(
      investor.client.mutation(api.wallet.provisioning.prepare, {}),
    ).rejects.toThrow();

    expect((await readDatabase(t)).wallets).toHaveLength(0);
  });

  it('distinguishes a missing wallet from a zero balance', async () => {
    const t = createTest();

    await initializeAsset(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    expect(
      await investor.client.query(api.wallet.provisioning.current, {}),
    ).toMatchObject({
      status: 'not_provisioned',
      canProvision: true,
      balances: null,
    });

    await investor.client.mutation(api.wallet.provisioning.prepare, {});

    expect(
      await investor.client.query(api.wallet.provisioning.current, {}),
    ).toMatchObject({
      status: 'ready',
      walletStatus: 'active',
      developmentOnly: true,
      financialOperationsEnabled: false,
      canProvision: false,

      balances: {
        availableAtomic: '0',
        pendingAtomic: '0',
        reservedAtomic: '0',
        totalAtomic: '0',
      },
    });
  });

  it('creates exactly three investor accounting records', async () => {
    const t = createTest();

    await initializeAsset(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const result = await investor.client.mutation(
      api.wallet.provisioning.prepare,
      {},
    );

    expect(result.created).toBe(true);

    const state = await readDatabase(t);

    expect(state.wallets).toHaveLength(1);
    expect(state.accounts).toHaveLength(6);

    expect(state.wallets[0].userId).toBe(investor.userId);

    const investorAccounts = state.accounts.filter(
      (account) => account.walletId === result.walletId,
    );

    expect(investorAccounts).toHaveLength(3);

    expect(investorAccounts.map((account) => account.kind).sort()).toEqual([
      'investor_available',
      'investor_pending',
      'investor_reserved',
    ]);

    for (const account of investorAccounts) {
      expect(account.normalSide).toBe('credit');
      expect(account.balanceAtomic).toBe('0');

      expect(account.accountKey).toBe(
        buildAccountKey({
          assetId: account.assetId,
          walletId: result.walletId,
          kind: account.kind,
        }),
      );
    }

    expect(state.transactions).toHaveLength(0);
    expect(state.postings).toHaveLength(0);
  });

  it('returns the existing wallet on repeated provisioning', async () => {
    const t = createTest();

    await initializeAsset(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const first = await investor.client.mutation(
      api.wallet.provisioning.prepare,
      {},
    );

    const before = await readDatabase(t);

    const retry = await investor.client.mutation(
      api.wallet.provisioning.prepare,
      {},
    );

    expect(retry).toMatchObject({
      walletId: first.walletId,
      created: false,
    });

    expect(await readDatabase(t)).toEqual(before);
  });

  it('keeps separate investors financially isolated', async () => {
    const t = createTest();

    await initializeAsset(t);

    const a = await seedInvestor(t, 'alice@example.invalid', 'a');

    const b = await seedInvestor(t, 'bob@example.invalid', 'b');

    const first = await a.client.mutation(api.wallet.provisioning.prepare, {});

    expect(
      await b.client.query(api.wallet.provisioning.current, {}),
    ).toMatchObject({
      status: 'not_provisioned',
      balances: null,
    });

    const second = await b.client.mutation(api.wallet.provisioning.prepare, {});

    expect(first.walletId).not.toBe(second.walletId);

    const state = await readDatabase(t);

    expect(state.wallets).toHaveLength(2);
    expect(state.accounts).toHaveLength(9);

    expect(state.wallets.map((wallet) => wallet.userId)).toEqual(
      expect.arrayContaining([a.userId, b.userId]),
    );
  });

  it('does not reactivate a frozen wallet', async () => {
    const t = createTest();

    await initializeAsset(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const result = await investor.client.mutation(
      api.wallet.provisioning.prepare,
      {},
    );

    await t.run(async (ctx) => {
      await ctx.db.patch(result.walletId, {
        status: 'frozen',
        frozenAt: Date.now(),
      });
    });

    expect(
      await investor.client.mutation(api.wallet.provisioning.prepare, {}),
    ).toMatchObject({
      created: false,
      walletStatus: 'frozen',
    });

    expect(
      await investor.client.query(api.wallet.provisioning.current, {}),
    ).toMatchObject({
      status: 'ready',
      walletStatus: 'frozen',
      financialOperationsEnabled: false,
    });
  });

  it('blocks new wallets for a disabled asset', async () => {
    const t = createTest();

    const asset = await initializeAsset(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    await t.run(async (ctx) => {
      await ctx.db.patch(asset.assetId, {
        status: 'disabled',
      });
    });

    await expect(
      investor.client.mutation(api.wallet.provisioning.prepare, {}),
    ).rejects.toThrow();

    expect((await readDatabase(t)).wallets).toHaveLength(0);
  });

  it('blocks writes but preserves reads when the feature is disabled', async () => {
    const t = createTest();

    await initializeAsset(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    await investor.client.mutation(api.wallet.provisioning.prepare, {});

    vi.stubEnv('WALLET_DEV_PROVISIONING_ENABLED', 'false');

    await expect(
      investor.client.mutation(api.wallet.provisioning.prepare, {}),
    ).rejects.toThrow();

    expect(
      await investor.client.query(api.wallet.provisioning.current, {}),
    ).toMatchObject({
      status: 'ready',
      provisioningEnabled: false,
      balances: {
        totalAtomic: '0',
      },
    });
  });

  it('does not recreate a missing financial account', async () => {
    const t = createTest();

    await initializeAsset(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const result = await investor.client.mutation(
      api.wallet.provisioning.prepare,
      {},
    );

    await t.run(async (ctx) => {
      const accounts = await ctx.db
        .query('ledgerAccounts')
        .withIndex('by_wallet', (q) => q.eq('walletId', result.walletId))
        .collect();

      await ctx.db.delete(accounts[0]._id);
    });

    const before = await readDatabase(t);

    await expect(
      investor.client.mutation(api.wallet.provisioning.prepare, {}),
    ).rejects.toThrow();

    expect(await readDatabase(t)).toEqual(before);
  });
});

// Verify compatibility with the accounting engine.

describe('Provisioned wallet ledger compatibility', () => {
  it('preserves posted balances during provisioning retries', async () => {
    const t = createTest();

    const asset = await initializeAsset(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const wallet = await investor.client.mutation(
      api.wallet.provisioning.prepare,
      {},
    );

    // Synthetic credit inside the isolated test database.
    // No deployed financial posting endpoint is involved.

    await t.run(async (ctx) => {
      const custody = await ctx.db
        .query('ledgerAccounts')
        .withIndex('by_wallet_asset_kind', (q) =>
          q
            .eq('walletId', undefined)
            .eq('assetId', asset.assetId)
            .eq('kind', 'platform_custody'),
        )
        .unique();

      const available = await ctx.db
        .query('ledgerAccounts')
        .withIndex('by_wallet_asset_kind', (q) =>
          q
            .eq('walletId', wallet.walletId)
            .eq('assetId', asset.assetId)
            .eq('kind', 'investor_available'),
        )
        .unique();

      if (!custody || !available) {
        throw new Error('Test accounts unavailable.');
      }

      await postLedgerTransaction(ctx, {
        assetId: asset.assetId,

        idempotencyKey: 'test:provisioned-wallet:1',
        sourceKey: 'test:synthetic-event:1',

        entries: [
          {
            accountId: custody._id,
            side: 'debit',
            amountAtomic: '125750000',
          },
          {
            accountId: available._id,
            side: 'credit',
            amountAtomic: '125750000',
          },
        ],
      });
    });

    const before = await readDatabase(t);

    await initializeAsset(t);

    await investor.client.mutation(api.wallet.provisioning.prepare, {});

    expect(await readDatabase(t)).toEqual(before);

    expect(
      await investor.client.query(api.wallet.provisioning.current, {}),
    ).toMatchObject({
      financialOperationsEnabled: false,

      balances: {
        availableAtomic: '125750000',
        pendingAtomic: '0',
        reservedAtomic: '0',
        totalAtomic: '125750000',
      },
    });
  });
});
