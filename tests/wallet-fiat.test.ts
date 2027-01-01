/// <reference types="vite/client" />

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import { api, internal } from '../convex/_generated/api';

import {
  parseDisplayAmount,
  formatAtomicAmount,
} from '../convex/wallet/amounts';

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
  vi.stubEnv('WALLET_DEV_FIAT_ENABLED', 'true');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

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
      expiresAt: now + 3600000,
    });

    return {
      userId,
      sessionId,
    };
  });

  return t.withIdentity({
    issuer: ISSUER,
    subject: result.userId,
    sid: result.sessionId,
  });
}

async function initialize(t: TestContext) {
  const testAsset = await t.mutation(
    internal.wallet.assets.initializeDevelopmentAsset,
    {},
  );

  const fiatAsset = await t.mutation(
    internal.wallet.fiat.initializeSandboxAsset,
    {},
  );

  return {
    testAsset,
    fiatAsset,
  };
}

describe('Fiat amount precision', () => {
  it('converts naira to kobo exactly', () => {
    expect(parseDisplayAmount('0.01', 2)).toBe('1');

    expect(parseDisplayAmount('1500.50', 2)).toBe('150050');

    expect(formatAtomicAmount('150050', 2)).toBe('1500.50');
  });

  it('rejects invalid fiat amounts', () => {
    expect(() => parseDisplayAmount('1.001', 2)).toThrow();

    expect(() => parseDisplayAmount('-100', 2)).toThrow();

    expect(() => parseDisplayAmount('1e3', 2)).toThrow();
  });
});

describe('Sandbox fiat initialization', () => {
  it('creates an isolated fiat asset', async () => {
    const t = createTest();

    const { testAsset, fiatAsset } = await initialize(t);

    expect(testAsset.assetId).not.toBe(fiatAsset.assetId);

    const asset = await t.run(async (ctx) => ctx.db.get(fiatAsset.assetId));

    expect(asset).toMatchObject({
      symbol: 'NGN_TEST',
      networkKey: 'fiat-sandbox',
      decimals: 2,
      status: 'enabled',
    });

    const retry = await t.mutation(
      internal.wallet.fiat.initializeSandboxAsset,
      {},
    );

    expect(retry).toMatchObject({
      assetId: fiatAsset.assetId,
      created: false,
    });
  });

  it('rejects initialization when disabled', async () => {
    const t = createTest();

    vi.stubEnv('WALLET_DEV_FIAT_ENABLED', 'false');

    await expect(
      t.mutation(internal.wallet.fiat.initializeSandboxAsset, {}),
    ).rejects.toThrow();
  });
});

describe('Investor fiat accounts', () => {
  it('denies anonymous access', async () => {
    const t = createTest();

    await initialize(t);

    expect(await t.query(api.wallet.fiat.current, {})).toBeNull();

    await expect(t.mutation(api.wallet.fiat.prepare, {})).rejects.toThrow();
  });

  it('requires an existing investor wallet', async () => {
    const t = createTest();

    await initialize(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    expect(await investor.query(api.wallet.fiat.current, {})).toMatchObject({
      requiresBaseWallet: true,
      canProvision: false,
      balances: null,
    });

    await expect(
      investor.mutation(api.wallet.fiat.prepare, {}),
    ).rejects.toThrow();
  });

  it('creates zero-balance fiat accounts without changing TEST accounts', async () => {
    const t = createTest();

    const { testAsset } = await initialize(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const wallet = await investor.mutation(api.wallet.provisioning.prepare, {});

    const readTestAccounts = () =>
      t.run(async (ctx) => {
        const records = await ctx.db
          .query('ledgerAccounts')
          .withIndex('by_wallet', (q) => q.eq('walletId', wallet.walletId))
          .collect();

        return records.filter(
          (account) => account.assetId === testAsset.assetId,
        );
      });

    const before = await readTestAccounts();

    const result = await investor.mutation(api.wallet.fiat.prepare, {});

    expect(result).toMatchObject({
      created: true,
      walletId: wallet.walletId,
    });

    expect(await readTestAccounts()).toEqual(before);

    expect(await investor.query(api.wallet.fiat.current, {})).toMatchObject({
      status: 'ready',

      currency: 'NGN',
      simulated: true,
      financialOperationsEnabled: false,

      balances: {
        availableAtomic: '0',
        pendingAtomic: '0',
        reservedAtomic: '0',
        totalAtomic: '0',
      },
    });

    const retry = await investor.mutation(api.wallet.fiat.prepare, {});

    expect(retry.created).toBe(false);

    const state = await t.run(async (ctx) => ({
      wallets: await ctx.db.query('wallets').collect(),
      accounts: await ctx.db.query('ledgerAccounts').collect(),
      transactions: await ctx.db.query('ledgerTransactions').collect(),
    }));

    expect(state.wallets).toHaveLength(1);
    expect(state.accounts).toHaveLength(12);
    expect(state.transactions).toHaveLength(0);
  });

  it('keeps investors isolated', async () => {
    const t = createTest();

    await initialize(t);

    const alice = await seedInvestor(t, 'alice@example.invalid', 'a');

    const bob = await seedInvestor(t, 'bob@example.invalid', 'b');

    await alice.mutation(api.wallet.provisioning.prepare, {});
    await alice.mutation(api.wallet.fiat.prepare, {});

    expect(await bob.query(api.wallet.fiat.current, {})).toMatchObject({
      status: 'not_provisioned',
      balances: null,
    });
  });

  it('rejects provisioning for a frozen wallet', async () => {
    const t = createTest();

    await initialize(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const wallet = await investor.mutation(api.wallet.provisioning.prepare, {});

    await t.run(async (ctx) => {
      await ctx.db.patch(wallet.walletId, {
        status: 'frozen',
        frozenAt: Date.now(),
      });
    });

    await expect(
      investor.mutation(api.wallet.fiat.prepare, {}),
    ).rejects.toThrow();
  });

  it('does not recreate deleted fiat accounts', async () => {
    const t = createTest();

    const { fiatAsset } = await initialize(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const wallet = await investor.mutation(api.wallet.provisioning.prepare, {});

    await investor.mutation(api.wallet.fiat.prepare, {});

    await t.run(async (ctx) => {
      const accounts = await ctx.db
        .query('ledgerAccounts')
        .withIndex('by_wallet', (q) => q.eq('walletId', wallet.walletId))
        .collect();

      for (const account of accounts) {
        if (account.assetId === fiatAsset.assetId) {
          await ctx.db.delete(account._id);
        }
      }
    });

    await expect(
      investor.mutation(api.wallet.fiat.prepare, {}),
    ).rejects.toThrow();
  });
});
