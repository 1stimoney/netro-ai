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
  vi.stubEnv('PAYMENT_DEV_LEDGER_CREDIT_ENABLED', 'false');

  vi.stubEnv('WALLET_DEV_PROVISIONING_ENABLED', 'true');
  vi.stubEnv('WALLET_DEV_FIAT_ENABLED', 'true');

  vi.stubEnv('PAYMENT_PROVIDER', 'mock');
  vi.stubEnv('PAYMENT_ENVIRONMENT', 'sandbox');
  vi.stubEnv('PAYMENT_DEV_ENABLED', 'true');
  vi.stubEnv('PAYMENT_LIVE_ENABLED', 'false');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/* TEST SETUP */

async function setup(
  outcome: 'succeeded' | 'declined' = 'succeeded',
  verify = true,
) {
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

    return {
      userId,
      sessionId,
    };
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
    outcome,
  });

  if (verify) {
    await t.mutation(internal.payments.verification.verify, { depositId });
  }

  const statement = {
    settlementReference: 'mock-settle:test-001',

    providerReference: `mock:${created.deposit.reference}`,

    currency: 'USD' as const,

    amountAtomic: '50000',
  };

  return {
    t,
    investor,
    wallet,
    depositId,
    statement,
  };
}

/* STATEMENT IMPORT */

describe('Mock settlement statements', () => {
  it('records a synthetic statement', async () => {
    const { t, statement } = await setup();

    const result = await t.mutation(
      internal.payments.settlement.recordStatement,
      statement,
    );

    expect(result).toMatchObject({
      created: true,

      amountAtomic: '50000',

      simulated: true,
    });
  });

  it('returns the existing statement on retry', async () => {
    const { t, statement } = await setup();

    const first = await t.mutation(
      internal.payments.settlement.recordStatement,
      statement,
    );

    const retry = await t.mutation(
      internal.payments.settlement.recordStatement,
      statement,
    );

    expect(retry).toMatchObject({
      created: false,

      statementId: first.statementId,
    });

    const records = await t.run(async (ctx) =>
      ctx.db.query('mockSettlementStatements').collect(),
    );

    expect(records).toHaveLength(1);
  });

  it('rejects conflicting settlement amounts', async () => {
    const { t, statement } = await setup();

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    await expect(
      t.mutation(internal.payments.settlement.recordStatement, {
        ...statement,
        amountAtomic: '75000',
      }),
    ).rejects.toThrow();
  });

  it('rejects another settlement for the same payment', async () => {
    const { t, statement } = await setup();

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    await expect(
      t.mutation(internal.payments.settlement.recordStatement, {
        ...statement,

        settlementReference: 'mock-settle:another-reference',
      }),
    ).rejects.toThrow();
  });
});

/* SETTLEMENT RECONCILIATION */

describe('Simulated settlement reconciliation', () => {
  it('requires a settlement statement', async () => {
    const { t, depositId } = await setup();

    await expect(
      t.mutation(internal.payments.settlement.reconcile, { depositId }),
    ).rejects.toThrow('Mock settlement statement is unavailable.');
  });

  it('requires prior payment verification', async () => {
    const { t, depositId, statement } = await setup('succeeded', false);

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    await expect(
      t.mutation(internal.payments.settlement.reconcile, { depositId }),
    ).rejects.toThrow();
  });

  it('reconciles a matching successful payment', async () => {
    const { t, depositId, statement } = await setup();

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    const result = await t.mutation(internal.payments.settlement.reconcile, {
      depositId,
    });

    expect(result).toMatchObject({
      created: true,

      depositId,

      amountAtomic: '50000',
      currency: 'USD',

      status: 'reconciled',

      simulated: true,

      simulatedSettlementReconciled: true,

      realSettlementVerified: false,

      ledgerCredited: false,
    });
  });

  it('does not duplicate reconciliations', async () => {
    const { t, depositId, statement } = await setup();

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    const first = await t.mutation(internal.payments.settlement.reconcile, {
      depositId,
    });

    const retry = await t.mutation(internal.payments.settlement.reconcile, {
      depositId,
    });

    expect(retry).toMatchObject({
      created: false,

      reconciliationId: first.reconciliationId,

      reconciledAt: first.reconciledAt,
    });

    const records = await t.run(async (ctx) =>
      ctx.db.query('settlementReconciliations').collect(),
    );

    expect(records).toHaveLength(1);
  });

  it('rejects mismatched settlement amounts', async () => {
    const { t, depositId, statement } = await setup();

    await t.mutation(internal.payments.settlement.recordStatement, {
      ...statement,
      amountAtomic: '49900',
    });

    await expect(
      t.mutation(internal.payments.settlement.reconcile, { depositId }),
    ).rejects.toThrow('Settlement amount does not match');

    const records = await t.run(async (ctx) =>
      ctx.db.query('settlementReconciliations').collect(),
    );

    expect(records).toHaveLength(0);
  });

  it('rejects declined payments', async () => {
    const { t, depositId, statement } = await setup('declined');

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    await expect(
      t.mutation(internal.payments.settlement.reconcile, { depositId }),
    ).rejects.toThrow();
  });

  it('rejects restricted wallets', async () => {
    const { t, wallet, depositId, statement } = await setup();

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    await t.run(async (ctx) => {
      await ctx.db.patch(wallet.walletId, {
        status: 'frozen',

        frozenAt: Date.now(),
      });
    });

    await expect(
      t.mutation(internal.payments.settlement.reconcile, { depositId }),
    ).rejects.toThrow();
  });

  it('rejects a modified verification record', async () => {
    const { t, depositId, statement } = await setup();

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    await t.run(async (ctx) => {
      const verification = await ctx.db
        .query('paymentVerifications')
        .withIndex('by_deposit', (q) => q.eq('depositId', depositId))
        .unique();

      if (!verification) {
        throw new Error('Test verification missing.');
      }

      await ctx.db.patch(verification._id, {
        amountAtomic: '90000',
      });
    });

    await expect(
      t.mutation(internal.payments.settlement.reconcile, { depositId }),
    ).rejects.toThrow();
  });

  it('rejects reconciliation when live mode is enabled', async () => {
    const { t, depositId, statement } = await setup();

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    vi.stubEnv('PAYMENT_LIVE_ENABLED', 'true');

    await expect(
      t.mutation(internal.payments.settlement.reconcile, { depositId }),
    ).rejects.toThrow();
  });

  it('does not credit balances after reconciliation', async () => {
    const { t, investor, depositId, statement } = await setup();

    const before = await investor.query(api.wallet.usd.current, {});

    await t.mutation(internal.payments.settlement.recordStatement, statement);

    await t.mutation(internal.payments.settlement.reconcile, { depositId });

    const after = await investor.query(api.wallet.usd.current, {});

    expect(after).toEqual(before);

    const state = await t.run(async (ctx) => ({
      transactions: await ctx.db.query('ledgerTransactions').collect(),

      postings: await ctx.db.query('ledgerPostings').collect(),

      deposit: await ctx.db.get(depositId),
    }));

    expect(state.transactions).toHaveLength(0);
    expect(state.postings).toHaveLength(0);

    expect(state.deposit).toMatchObject({
      settlementVerified: false,

      ledgerCredited: false,
    });
  });
});
