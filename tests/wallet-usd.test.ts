/// <reference types="vite/client" />

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import { api, internal } from '../convex/_generated/api';

import {
  parseDisplayAmount,
  formatAtomicAmount,
} from '../convex/wallet/amounts';

import { findLedgerAccount } from '../convex/wallet/accounts';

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

  const usdAsset = await t.mutation(
    internal.wallet.usd.initializeSandboxAsset,
    {},
  );

  return {
    testAsset,
    usdAsset,
  };
}

describe('USD amount precision', () => {
  it('converts dollars to cents exactly', () => {
    expect(parseDisplayAmount('0.01', 2)).toBe('1');

    expect(parseDisplayAmount('250.50', 2)).toBe('25050');

    expect(formatAtomicAmount('25050', 2)).toBe('250.50');
  });

  it('rejects invalid dollar amounts', () => {
    expect(() => parseDisplayAmount('1.001', 2)).toThrow();

    expect(() => parseDisplayAmount('-100', 2)).toThrow();

    expect(() => parseDisplayAmount('1e3', 2)).toThrow();
  });
});

describe('USD sandbox wallet', () => {
  it('initializes the USD asset once', async () => {
    const t = createTest();

    const { usdAsset } = await initialize(t);

    const retry = await t.mutation(
      internal.wallet.usd.initializeSandboxAsset,
      {},
    );

    expect(retry).toMatchObject({
      assetId: usdAsset.assetId,
      created: false,
    });

    const asset = await t.run(async (ctx) => ctx.db.get(usdAsset.assetId));

    expect(asset).toMatchObject({
      symbol: 'USD_TEST',
      assetReference: 'USD',
      decimals: 2,
    });
  });

  it('denies anonymous access', async () => {
    const t = createTest();

    await initialize(t);

    expect(await t.query(api.wallet.usd.current, {})).toBeNull();

    await expect(t.mutation(api.wallet.usd.prepare, {})).rejects.toThrow();
  });

  it('prepares a new investor wallet', async () => {
    const t = createTest();

    await initialize(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const before = await investor.query(api.wallet.usd.current, {});

    expect(before).toMatchObject({
      status: 'not_provisioned',
      canProvision: true,
      balances: null,
    });

    const first = await investor.mutation(api.wallet.usd.prepare, {});

    expect(first.created).toBe(true);

    const retry = await investor.mutation(api.wallet.usd.prepare, {});

    expect(retry).toMatchObject({
      created: false,
      walletId: first.walletId,
    });

    expect(await investor.query(api.wallet.usd.current, {})).toMatchObject({
      status: 'ready',
      currency: 'USD',
      simulated: true,
      financialOperationsEnabled: false,

      balances: {
        availableAtomic: '0',
        pendingAtomic: '0',
        reservedAtomic: '0',
        totalAtomic: '0',
      },
    });

    const state = await t.run(async (ctx) => ({
      wallets: await ctx.db.query('wallets').collect(),

      accounts: await ctx.db.query('ledgerAccounts').collect(),

      transactions: await ctx.db.query('ledgerTransactions').collect(),
    }));

    expect(state.wallets).toHaveLength(1);
    expect(state.accounts).toHaveLength(12);
    expect(state.transactions).toHaveLength(0);
  });

  it('preserves existing NGN accounts and balances', async () => {
    const t = createTest();

    await initialize(t);

    const ngnAsset = await t.mutation(
      internal.wallet.fiat.initializeSandboxAsset,
      {},
    );

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const wallet = await investor.mutation(api.wallet.provisioning.prepare, {});

    await investor.mutation(api.wallet.fiat.prepare, {});

    // Create a simulated NGN balance using the
    // ledger inside the isolated test database.

    await t.run(async (ctx) => {
      const custody = await findLedgerAccount(ctx, {
        assetId: ngnAsset.assetId,
        kind: 'platform_custody',
      });

      const available = await findLedgerAccount(ctx, {
        assetId: ngnAsset.assetId,
        walletId: wallet.walletId,
        kind: 'investor_available',
      });

      if (!custody || !available) {
        throw new Error('Test accounts missing.');
      }

      await postLedgerTransaction(ctx, {
        assetId: ngnAsset.assetId,

        idempotencyKey: 'test:ngn-credit:1',
        sourceKey: 'test:ngn-event:1',

        entries: [
          {
            accountId: custody._id,
            side: 'debit',
            amountAtomic: '100000',
          },
          {
            accountId: available._id,
            side: 'credit',
            amountAtomic: '100000',
          },
        ],
      });
    });

    const readNgn = () => investor.query(api.wallet.fiat.current, {});

    const before = await readNgn();

    expect(before).toMatchObject({
      currency: 'NGN',
      balances: {
        availableAtomic: '100000',
      },
    });

    const usd = await investor.mutation(api.wallet.usd.prepare, {});

    expect(usd.walletId).toBe(wallet.walletId);

    expect(await readNgn()).toEqual(before);

    expect(await investor.query(api.wallet.usd.current, {})).toMatchObject({
      currency: 'USD',

      balances: {
        availableAtomic: '0',
        totalAtomic: '0',
      },
    });
  });

  it('isolates separate investors', async () => {
    const t = createTest();

    await initialize(t);

    const alice = await seedInvestor(t, 'alice@example.invalid', 'a');

    const bob = await seedInvestor(t, 'bob@example.invalid', 'b');

    await alice.mutation(api.wallet.usd.prepare, {});

    expect(await bob.query(api.wallet.usd.current, {})).toMatchObject({
      status: 'not_provisioned',
      balances: null,
    });
  });

  it('blocks provisioning when disabled', async () => {
    const t = createTest();

    await initialize(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    vi.stubEnv('WALLET_DEV_FIAT_ENABLED', 'false');

    await expect(
      investor.mutation(api.wallet.usd.prepare, {}),
    ).rejects.toThrow();
  });

  it('rejects frozen wallets', async () => {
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
      investor.mutation(api.wallet.usd.prepare, {}),
    ).rejects.toThrow();
  });

  it('never recreates previously provisioned missing accounts', async () => {
    const t = createTest();

    const { usdAsset } = await initialize(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const wallet = await investor.mutation(api.wallet.usd.prepare, {});

    await t.run(async (ctx) => {
      const accounts = await ctx.db
        .query('ledgerAccounts')
        .withIndex('by_wallet', (q) => q.eq('walletId', wallet.walletId))
        .collect();

      for (const account of accounts) {
        if (account.assetId === usdAsset.assetId) {
          await ctx.db.delete(account._id);
        }
      }
    });

    await expect(
      investor.mutation(api.wallet.usd.prepare, {}),
    ).rejects.toThrow();
  });
});
