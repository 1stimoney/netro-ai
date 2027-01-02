/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';

import schema from '../convex/schema';
import { api, internal } from '../convex/_generated/api';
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

async function seedInvestor(t: TestContext) {
  const identity = await t.run(async (ctx) => {
    const now = Date.now();
    const userId = await ctx.db.insert('users', {
      email: 'maturity-investor@example.invalid',
      role: 'investor',
      status: 'active',
      emailVerifiedAt: now - 1000,
      profileCompleted: true,
      createdAt: now,
      updatedAt: now,
    });
    const sessionId = await ctx.db.insert('sessions', {
      userId,
      tokenHash: 'b'.repeat(64),
      createdAt: now,
      lastActiveAt: now,
      expiresAt: now + 60 * 60 * 1000,
    });
    return { userId, sessionId };
  });

  return {
    userId: identity.userId,
    client: t.withIdentity({
      issuer: ISSUER,
      subject: identity.userId,
      sid: identity.sessionId,
    }),
  };
}

describe('investment maturity settlement', () => {
  it('credits the final return and repays the original principal exactly once', async () => {
    const t = createTest();

    await t.mutation(internal.wallet.assets.initializeDevelopmentAsset, {});
    const usdAsset = await t.mutation(internal.wallet.usd.initializeSandboxAsset, {});
    const investor = await seedInvestor(t);
    const wallet = await investor.client.mutation(api.wallet.usd.prepare, {});

    const investmentId = await t.run(async (ctx) => {
      const now = Date.now();
      const startedAt = now - 24 * 60 * 60 * 1000 - 1;
      const maturityAt = now - 1;

      const custody = await findLedgerAccount(ctx, {
        assetId: usdAsset.assetId,
        kind: 'platform_custody',
      });
      const payable = await findLedgerAccount(ctx, {
        assetId: usdAsset.assetId,
        kind: 'platform_settlement_payable',
      });
      const available = await findLedgerAccount(ctx, {
        assetId: usdAsset.assetId,
        walletId: wallet.walletId,
        kind: 'investor_available',
      });

      if (!custody || !payable || !available) {
        throw new Error('Investment maturity test ledger accounts are missing.');
      }

      await postLedgerTransaction(ctx, {
        assetId: usdAsset.assetId,
        idempotencyKey: 'test:maturity:wallet-funding',
        sourceKey: 'test:maturity:wallet-funding-event',
        entries: [
          { accountId: custody._id, side: 'debit', amountAtomic: '20000' },
          { accountId: available._id, side: 'credit', amountAtomic: '20000' },
        ],
      });

      const productId = await ctx.db.insert('investmentProducts', {
        slug: 'maturity-settlement-test',
        name: 'Maturity Settlement Test',
        brand: 'Netro Test',
        category: 'ai_infrastructure',
        description: 'A test product for the scheduled maturity settlement path.',
        disclosure: 'Test simulation only. No real assets or funds are involved in this test.',
        minimumInvestmentAtomic: '1000',
        maximumInvestmentAtomic: '100000',
        returnRateBps: 100,
        frequency: 'daily',
        returnPeriods: 1,
        status: 'active',
        createdBy: investor.userId,
        updatedBy: investor.userId,
        createdAt: now,
        updatedAt: now,
        publishedAt: now,
      });

      const positionId = await ctx.db.insert('investments', {
        userId: investor.userId,
        walletId: wallet.walletId,
        assetId: usdAsset.assetId,
        productId,
        requestKey: 'c'.repeat(32),
        productNameSnapshot: 'Maturity Settlement Test',
        productBrandSnapshot: 'Netro Test',
        categorySnapshot: 'ai_infrastructure',
        principalAtomic: '10000',
        returnRateBps: 100,
        frequency: 'daily',
        returnPeriods: 1,
        status: 'active',
        startedAt,
        nextReturnAt: maturityAt,
        maturityAt,
        totalReturnsAtomic: '0',
        returnCount: 0,
        createdAt: startedAt,
        updatedAt: startedAt,
      });

      const principalDebit = await postLedgerTransaction(ctx, {
        assetId: usdAsset.assetId,
        idempotencyKey: `investment-principal:${positionId}`,
        sourceKey: `investment-position:${positionId}`,
        entries: [
          { accountId: available._id, side: 'debit', amountAtomic: '10000' },
          { accountId: payable._id, side: 'credit', amountAtomic: '10000' },
        ],
      });

      await ctx.db.patch(positionId, {
        principalLedgerTransactionId: principalDebit.transactionId,
      });

      return positionId;
    });

    const first = await t.mutation(
      internal.investments.returns.processPosition,
      { investmentId },
    );

    expect(first).toMatchObject({
      processed: 1,
      skipped: false,
      completed: true,
    });

    const settled = await t.run(async (ctx) => {
      const position = await ctx.db.get(investmentId);
      const available = await findLedgerAccount(ctx, {
        assetId: usdAsset.assetId,
        walletId: wallet.walletId,
        kind: 'investor_available',
      });
      const payable = await findLedgerAccount(ctx, {
        assetId: usdAsset.assetId,
        kind: 'platform_settlement_payable',
      });
      const receivable = await findLedgerAccount(ctx, {
        assetId: usdAsset.assetId,
        kind: 'platform_settlement_receivable',
      });
      return {
        position,
        available: available?.balanceAtomic,
        payable: payable?.balanceAtomic,
        receivable: receivable?.balanceAtomic,
        returns: await ctx.db.query('investmentReturns').collect(),
        transactions: await ctx.db.query('ledgerTransactions').collect(),
      };
    });

    expect(settled.position).toMatchObject({
      status: 'completed',
      principalAtomic: '10000',
      returnPeriods: 1,
      returnCount: 1,
      totalReturnsAtomic: '100',
      principalReturnedAt: expect.any(Number),
      maturedAt: expect.any(Number),
    });
    expect(settled.position?.principalReturnLedgerTransactionId).toBeDefined();
    expect(settled.available).toBe('20100');
    expect(settled.payable).toBe('0');
    expect(settled.receivable).toBe('100');
    expect(settled.returns).toHaveLength(1);
    expect(settled.transactions).toHaveLength(4);

    const activity = await investor.client.query(api.activity.list, {
      category: 'distributions',
      limit: 20,
    });
    expect(activity?.items.some((item) => item.id === `principal-return:${investmentId}`)).toBe(true);
    expect(activity?.items.some((item) => item.title === 'Scheduled investment return')).toBe(true);

    const retry = await t.mutation(
      internal.investments.returns.processPosition,
      { investmentId },
    );
    expect(retry).toMatchObject({
      processed: 0,
      skipped: true,
      completed: false,
    });

    const afterRetry = await t.run(async (ctx) => ({
      available: (await findLedgerAccount(ctx, {
        assetId: usdAsset.assetId,
        walletId: wallet.walletId,
        kind: 'investor_available',
      }))?.balanceAtomic,
      returns: await ctx.db.query('investmentReturns').collect(),
      transactions: await ctx.db.query('ledgerTransactions').collect(),
    }));

    expect(afterRetry.available).toBe('20100');
    expect(afterRetry.returns).toHaveLength(1);
    expect(afterRetry.transactions).toHaveLength(4);
  });
});
