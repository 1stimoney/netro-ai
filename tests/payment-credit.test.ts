/// <reference types="vite/client" />

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import { api, internal } from '../convex/_generated/api';

const modules = import.meta.glob([
  '../convex/**/*.{ts,js}',
  '!../convex/**/*.d.ts',
]);

const ISSUER = 'https://netro-test.example.invalid';

beforeEach(() => {
  vi.stubEnv('CONVEX_SITE_URL', ISSUER);

  vi.stubEnv('AUTH_SESSION_PREVIEW_ENABLED', 'true');
  vi.stubEnv('AUTH_REGISTRATION_MODE', 'multi_user_dev');

  vi.stubEnv('WALLET_DEV_PROVISIONING_ENABLED', 'true');
  vi.stubEnv('WALLET_DEV_FIAT_ENABLED', 'true');

  vi.stubEnv('PAYMENT_PROVIDER', 'mock');
  vi.stubEnv('PAYMENT_ENVIRONMENT', 'sandbox');
  vi.stubEnv('PAYMENT_DEV_ENABLED', 'true');
  vi.stubEnv('PAYMENT_LIVE_ENABLED', 'false');

  vi.stubEnv('PAYMENT_DEV_LEDGER_CREDIT_ENABLED', 'true');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/* TEST FIXTURE */

async function setup() {
  const t = convexTest(schema, modules);

  await t.mutation(internal.wallet.assets.initializeDevelopmentAsset, {});

  await t.mutation(internal.wallet.usd.initializeSandboxAsset, {});

  const identity = await t.run(async (ctx) => {
    const now = Date.now();

    const userId = await ctx.db.insert('users', {
      email: 'alice@example.invalid',

      role: 'investor',
      status: 'active',

      emailVerifiedAt: now - 1000,
      profileCompleted: false,

      createdAt: now,
      updatedAt: now,
    });

    const sessionId = await ctx.db.insert('sessions', {
      userId,

      tokenHash: 'a'.repeat(64),

      createdAt: now,
      lastActiveAt: now,
      expiresAt: now + 3600000,
    });

    return { userId, sessionId };
  });

  const investor = t.withIdentity({
    issuer: ISSUER,
    subject: identity.userId,
    sid: identity.sessionId,
  });

  const wallet = await investor.mutation(api.wallet.usd.prepare, {});

  const created = await investor.mutation(api.payments.deposits.create, {
    amount: '500.00',
    requestKey: 'a'.repeat(32),
  });

  const depositId = created.deposit.id;

  await t.mutation(internal.payments.deposits.resolve, {
    depositId,
    outcome: 'succeeded',
  });

  await t.mutation(internal.payments.verification.verify, { depositId });

  const statement = await t.mutation(
    internal.payments.settlement.recordStatement,
    {
      providerReference: `mock:${created.deposit.reference}`,

      settlementReference: 'mock-settle:credit-test-001',

      currency: 'USD',
      amountAtomic: '50000',
    },
  );

  const reconcile = () =>
    t.mutation(internal.payments.settlement.reconcile, { depositId });

  const readWallet = () => investor.query(api.wallet.usd.current, {});

  const readState = () =>
    t.run(async (ctx) => ({
      deposit: await ctx.db.get(depositId),

      transactions: await ctx.db.query('ledgerTransactions').collect(),

      postings: await ctx.db.query('ledgerPostings').collect(),

      reconciliations: await ctx.db
        .query('settlementReconciliations')
        .collect(),

      notifications: await ctx.db
        .query('notifications')
        .withIndex('by_user_event', (q) =>
          q
            .eq('userId', identity.userId)
            .eq('eventKey', `mock-deposit-credited:${depositId}`),
        )
        .collect(),

      accounts: await ctx.db.query('ledgerAccounts').collect(),
    }));

  return {
    t,
    investor,
    wallet,
    depositId,
    statementId: statement.statementId,
    reconcile,
    readWallet,
    readState,
  };
}

/* AUTOMATIC CREDIT */

describe('Simulated deposit credit', () => {
  it('credits the reconciled USD amount exactly', async () => {
    const { depositId, reconcile, readWallet, readState } = await setup();

    expect(await readWallet()).toMatchObject({
      balances: {
        availableAtomic: '0',
      },
    });

    const result = await reconcile();

    expect(result).toMatchObject({
      created: true,
      depositId,

      simulated: true,
      simulatedSettlementReconciled: true,
      realSettlementVerified: false,

      ledgerCredited: true,
      newlyCredited: true,
    });

    expect(result.ledgerTransactionId).not.toBeNull();

    expect(await readWallet()).toMatchObject({
      currency: 'USD',
      simulated: true,
      financialOperationsEnabled: false,

      balances: {
        availableAtomic: '50000',
        pendingAtomic: '0',
        reservedAtomic: '0',
        totalAtomic: '50000',
      },
    });

    const state = await readState();

    expect(state.deposit).toMatchObject({
      ledgerCredited: true,

      ledgerTransactionId: result.ledgerTransactionId,

      settlementVerified: false,
    });

    expect(state.transactions).toHaveLength(1);
    expect(state.postings).toHaveLength(2);
    expect(state.reconciliations).toHaveLength(1);
    expect(state.notifications).toHaveLength(1);

    expect(state.transactions[0]).toMatchObject({
      totalAtomic: '50000',
      postingCount: 2,
      kind: 'posting',
    });

    expect(state.postings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          side: 'debit',
          amountAtomic: '50000',
        }),

        expect.objectContaining({
          side: 'credit',
          amountAtomic: '50000',
        }),
      ]),
    );

    expect(state.notifications[0]).toMatchObject({
      title: 'Test deposit credited',
      category: 'platform',
    });

    expect(state.notifications[0].message).toContain(
      'no monetary or redemption value',
    );
  });

  it('does not credit the same deposit twice', async () => {
    const { reconcile, readWallet, readState } = await setup();

    const first = await reconcile();
    const retry = await reconcile();

    expect(retry).toMatchObject({
      created: false,

      ledgerCredited: true,
      newlyCredited: false,

      reconciliationId: first.reconciliationId,
      ledgerTransactionId: first.ledgerTransactionId,
      creditedAt: first.creditedAt,
    });

    expect(await readWallet()).toMatchObject({
      balances: {
        availableAtomic: '50000',
      },
    });

    const state = await readState();

    expect(state.transactions).toHaveLength(1);
    expect(state.postings).toHaveLength(2);
    expect(state.notifications).toHaveLength(1);
  });

  it('preserves accounting records for other currencies', async () => {
    const { t, reconcile, readState } = await setup();

    const before = await readState();

    const usdAssetId = before.deposit?.assetId;

    expect(usdAssetId).toBeDefined();

    await reconcile();

    const after = await readState();

    expect(
      after.accounts.filter((account) => account.assetId !== usdAssetId),
    ).toEqual(
      before.accounts.filter((account) => account.assetId !== usdAssetId),
    );

    const asset = await t.run(async (ctx) => {
      if (!usdAssetId) return null;

      return await ctx.db.get(usdAssetId);
    });

    expect(asset).toMatchObject({
      symbol: 'USD_TEST',
      decimals: 2,
    });
  });
});

/* FEATURE FLAG PROTECTION */

describe('Ledger credit configuration', () => {
  it('allows reconciliation without ledger credit', async () => {
    const { reconcile, readWallet, readState } = await setup();

    vi.stubEnv('PAYMENT_DEV_LEDGER_CREDIT_ENABLED', 'false');

    const result = await reconcile();

    expect(result).toMatchObject({
      created: true,

      ledgerCredited: false,
      newlyCredited: false,

      ledgerTransactionId: null,
    });

    expect(await readWallet()).toMatchObject({
      balances: {
        availableAtomic: '0',
      },
    });

    const state = await readState();

    expect(state.reconciliations).toHaveLength(1);
    expect(state.transactions).toHaveLength(0);
    expect(state.notifications).toHaveLength(0);
  });

  it('credits a previously reconciled deposit once enabled', async () => {
    const { reconcile, readWallet } = await setup();

    vi.stubEnv('PAYMENT_DEV_LEDGER_CREDIT_ENABLED', 'false');

    const first = await reconcile();

    expect(first.ledgerCredited).toBe(false);

    vi.stubEnv('PAYMENT_DEV_LEDGER_CREDIT_ENABLED', 'true');

    const result = await reconcile();

    expect(result).toMatchObject({
      created: false,

      reconciliationId: first.reconciliationId,

      ledgerCredited: true,
      newlyCredited: true,
    });

    expect(await readWallet()).toMatchObject({
      balances: {
        availableAtomic: '50000',
      },
    });
  });

  it('rejects live payment mode', async () => {
    const { reconcile, readState } = await setup();

    vi.stubEnv('PAYMENT_LIVE_ENABLED', 'true');

    await expect(reconcile()).rejects.toThrow();

    const state = await readState();

    expect(state.transactions).toHaveLength(0);
    expect(state.reconciliations).toHaveLength(0);
  });
});

/* ACCOUNTING INTEGRITY */

describe('Deposit credit integrity', () => {
  it('rejects a frozen wallet', async () => {
    const { t, wallet, reconcile, readState } = await setup();

    await t.run(async (ctx) => {
      await ctx.db.patch(wallet.walletId, {
        status: 'frozen',
        frozenAt: Date.now(),
      });
    });

    await expect(reconcile()).rejects.toThrow();

    const state = await readState();

    expect(state.transactions).toHaveLength(0);
    expect(state.reconciliations).toHaveLength(0);
    expect(state.notifications).toHaveLength(0);
  });

  it('rejects settlement amount mismatches', async () => {
    const { t, statementId, reconcile, readState } = await setup();

    await t.run(async (ctx) => {
      await ctx.db.patch(statementId, {
        amountAtomic: '49900',
      });
    });

    await expect(reconcile()).rejects.toThrow();

    const state = await readState();

    expect(state.transactions).toHaveLength(0);
    expect(state.notifications).toHaveLength(0);
  });

  it('rolls back reconciliation if credit records conflict', async () => {
    const { t, depositId, reconcile, readWallet, readState } = await setup();

    // Inject an inconsistent marker in the isolated
    // test database to exercise the rollback path.

    await t.run(async (ctx) => {
      const deposit = await ctx.db.get(depositId);

      if (!deposit) {
        throw new Error('Test deposit unavailable.');
      }

      await ctx.db.insert('notifications', {
        userId: deposit.userId,
        category: 'platform',

        title: 'Conflicting test notification',
        message: 'Test fixture',

        eventKey: `mock-deposit-credited:${depositId}`,
        createdAt: Date.now(),
      });
    });

    await expect(reconcile()).rejects.toThrow();

    const state = await readState();

    expect(state.reconciliations).toHaveLength(0);
    expect(state.transactions).toHaveLength(0);
    expect(state.postings).toHaveLength(0);

    expect(await readWallet()).toMatchObject({
      balances: {
        availableAtomic: '0',
      },
    });
  });

  it('rejects inconsistent credit markers on retry', async () => {
    const { t, depositId, reconcile, readState } = await setup();

    await reconcile();

    await t.run(async (ctx) => {
      await ctx.db.patch(depositId, {
        ledgerCredited: false,
      });
    });

    await expect(reconcile()).rejects.toThrow();

    const state = await readState();

    expect(state.transactions).toHaveLength(1);
    expect(state.postings).toHaveLength(2);
  });

  it('reports credited status in subsequent verification', async () => {
    const { t, depositId, reconcile } = await setup();

    await reconcile();

    const result = await t.mutation(internal.payments.verification.verify, {
      depositId,
    });

    expect(result).toMatchObject({
      created: false,
      ledgerCredited: true,
      settlementVerified: false,
    });
  });
});
