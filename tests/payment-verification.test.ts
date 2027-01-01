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
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/* TEST SETUP */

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

  await investor.mutation(api.wallet.usd.prepare, {});

  const result = await investor.mutation(api.payments.deposits.create, {
    amount: '500.00',
    requestKey: 'a'.repeat(32),
  });

  return {
    t,
    investor,
    depositId: result.deposit.id,
  };
}

/* RECEIPT CREATION */

describe('Mock payment receipts', () => {
  it('records one receipt when a payment resolves', async () => {
    const { t, depositId } = await setup();

    await t.mutation(internal.payments.deposits.resolve, {
      depositId,
      outcome: 'succeeded',
    });

    const receipts = await t.run(async (ctx) =>
      ctx.db.query('mockPaymentReceipts').collect(),
    );

    expect(receipts).toHaveLength(1);

    expect(receipts[0]).toMatchObject({
      depositId,

      amountAtomic: '50000',
      currency: 'USD',

      provider: 'mock',
      environment: 'sandbox',
      simulated: true,

      outcome: 'succeeded',
    });
  });

  it('does not create duplicate receipts on retry', async () => {
    const { t, depositId } = await setup();

    const args = {
      depositId,
      outcome: 'succeeded' as const,
    };

    await t.mutation(internal.payments.deposits.resolve, args);

    const retry = await t.mutation(internal.payments.deposits.resolve, args);

    expect(retry.changed).toBe(false);

    const receipts = await t.run(async (ctx) =>
      ctx.db.query('mockPaymentReceipts').collect(),
    );

    expect(receipts).toHaveLength(1);
  });
});

/* PAYMENT VERIFICATION */

describe('Payment verification', () => {
  it('rejects pending deposits', async () => {
    const { t, depositId } = await setup();

    await expect(
      t.mutation(internal.payments.verification.verify, { depositId }),
    ).rejects.toThrow();
  });

  it('verifies a matching successful payment', async () => {
    const { t, depositId } = await setup();

    await t.mutation(internal.payments.deposits.resolve, {
      depositId,
      outcome: 'succeeded',
    });

    const result = await t.mutation(internal.payments.verification.verify, {
      depositId,
    });

    expect(result).toMatchObject({
      created: true,

      depositId,

      outcome: 'succeeded',
      simulated: true,

      verificationMethod: 'mock_receipt_match',

      eligibleForSimulatedSettlement: true,

      settlementVerified: false,
      ledgerCredited: false,
    });
  });

  it('does not duplicate verification records', async () => {
    const { t, depositId } = await setup();

    await t.mutation(internal.payments.deposits.resolve, {
      depositId,
      outcome: 'succeeded',
    });

    const first = await t.mutation(internal.payments.verification.verify, {
      depositId,
    });

    const retry = await t.mutation(internal.payments.verification.verify, {
      depositId,
    });

    expect(retry).toMatchObject({
      created: false,
      verificationId: first.verificationId,
      verifiedAt: first.verifiedAt,
    });

    const records = await t.run(async (ctx) =>
      ctx.db.query('paymentVerifications').collect(),
    );

    expect(records).toHaveLength(1);
  });

  it.each(['declined', 'cancelled'] as const)(
    'does not qualify %s payments for settlement',
    async (outcome) => {
      const { t, depositId } = await setup();

      await t.mutation(internal.payments.deposits.resolve, {
        depositId,
        outcome,
      });

      const result = await t.mutation(internal.payments.verification.verify, {
        depositId,
      });

      expect(result).toMatchObject({
        outcome,

        eligibleForSimulatedSettlement: false,
        settlementVerified: false,
        ledgerCredited: false,
      });
    },
  );

  it('does not qualify an expired payment for settlement', async () => {
    const { t, depositId } = await setup();

    await t.run(async (ctx) => {
      const now = Date.now();

      await ctx.db.patch(depositId, {
        createdAt: now - 1801000,
        expiresAt: now - 1000,
      });
    });

    await t.mutation(internal.payments.deposits.resolve, {
      depositId,
      outcome: 'expired',
    });

    const result = await t.mutation(internal.payments.verification.verify, {
      depositId,
    });

    expect(result).toMatchObject({
      outcome: 'expired',
      eligibleForSimulatedSettlement: false,
    });
  });
});

/* INCONSISTENCY PROTECTION */

describe('Verification integrity', () => {
  it('rejects a payment without a provider receipt', async () => {
    const { t, depositId } = await setup();

    // Simulate a legacy record in the isolated test DB.

    await t.run(async (ctx) => {
      const now = Date.now();

      await ctx.db.patch(depositId, {
        status: 'succeeded',
        resolvedAt: now,
        updatedAt: now,
      });
    });

    await expect(
      t.mutation(internal.payments.verification.verify, { depositId }),
    ).rejects.toThrow('Mock provider receipt is unavailable.');
  });

  it('rejects a receipt with a different amount', async () => {
    const { t, depositId } = await setup();

    await t.mutation(internal.payments.deposits.resolve, {
      depositId,
      outcome: 'succeeded',
    });

    await t.run(async (ctx) => {
      const receipt = await ctx.db
        .query('mockPaymentReceipts')
        .withIndex('by_deposit', (q) => q.eq('depositId', depositId))
        .unique();

      if (!receipt) {
        throw new Error('Test receipt unavailable.');
      }

      await ctx.db.patch(receipt._id, {
        amountAtomic: '75000',
      });
    });

    await expect(
      t.mutation(internal.payments.verification.verify, { depositId }),
    ).rejects.toThrow();

    const verifications = await t.run(async (ctx) =>
      ctx.db.query('paymentVerifications').collect(),
    );

    expect(verifications).toHaveLength(0);
  });

  it('rechecks payment consistency on verification retry', async () => {
    const { t, depositId } = await setup();

    await t.mutation(internal.payments.deposits.resolve, {
      depositId,
      outcome: 'succeeded',
    });

    await t.mutation(internal.payments.verification.verify, { depositId });

    // Deliberately corrupt an isolated test record.

    await t.run(async (ctx) => {
      await ctx.db.patch(depositId, {
        amountAtomic: '90000',
      });
    });

    await expect(
      t.mutation(internal.payments.verification.verify, { depositId }),
    ).rejects.toThrow();
  });

  it('rejects verification when live mode is enabled', async () => {
    const { t, depositId } = await setup();

    await t.mutation(internal.payments.deposits.resolve, {
      depositId,
      outcome: 'succeeded',
    });

    vi.stubEnv('PAYMENT_LIVE_ENABLED', 'true');

    await expect(
      t.mutation(internal.payments.verification.verify, { depositId }),
    ).rejects.toThrow();
  });

  it('does not credit balances after verification', async () => {
    const { t, investor, depositId } = await setup();

    const before = await investor.query(api.wallet.usd.current, {});

    await t.mutation(internal.payments.deposits.resolve, {
      depositId,
      outcome: 'succeeded',
    });

    await t.mutation(internal.payments.verification.verify, { depositId });

    const after = await investor.query(api.wallet.usd.current, {});

    expect(after).toEqual(before);

    const state = await t.run(async (ctx) => ({
      transactions: await ctx.db.query('ledgerTransactions').collect(),

      postings: await ctx.db.query('ledgerPostings').collect(),
    }));

    expect(state.transactions).toHaveLength(0);
    expect(state.postings).toHaveLength(0);
  });
});
