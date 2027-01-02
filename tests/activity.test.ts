/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convexTest } from 'convex-test';

import schema from '../convex/schema';
import { api } from '../convex/_generated/api';
import type { Id } from '../convex/_generated/dataModel';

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

async function seedUser(
  t: TestContext,
  email: string,
  role: 'investor' | 'admin',
  tokenCharacter: string,
) {
  const result = await t.run(async (ctx) => {
    const now = Date.now();
    const userId = await ctx.db.insert('users', {
      email,
      role,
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
    return { userId, sessionId };
  });

  return {
    userId: result.userId,
    client: t.withIdentity({
      issuer: ISSUER,
      subject: result.userId,
      sid: result.sessionId,
    }),
  };
}

async function seedFlutterwaveDeposit(
  t: TestContext,
  userId: Id<'users'>,
  assetId: Id<'walletAssets'>,
  tokenCharacter: string,
) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const walletId = await ctx.db.insert('wallets', {
      userId,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    const requestKey = tokenCharacter.repeat(32);
    return await ctx.db.insert('flutterwaveDeposits', {
      userId,
      walletId,
      assetId,
      requestKey,
      txRef: `netro_${userId}_${requestKey}`,
      provider: 'flutterwave',
      environment: 'sandbox',
      simulated: true,
      paymentMethod: 'card',
      currency: 'USD',
      amountAtomic: '24500',
      status: 'succeeded',
      paymentVerified: true,
      ledgerCredited: true,
      providerTransactionId: `987654${tokenCharacter.charCodeAt(0)}`,
      flwRef: `TEST-REF-${tokenCharacter}`,
      paidAmountAtomic: '24500',
      providerCreatedAt: now - 2500,
      verifiedAt: now - 2000,
      creditedAt: now - 1000,
      verificationSource: 'webhook',
      createdAt: now - 3000,
      updatedAt: now - 1000,
      expiresAt: now + 60 * 60 * 1000,
    });
  });
}

async function seedDeposit(
  t: TestContext,
  userId: Id<'users'>,
  assetId: Id<'walletAssets'>,
  tokenCharacter: string,
) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const walletId = await ctx.db.insert('wallets', {
      userId,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    const requestKey = tokenCharacter.repeat(32);
    const reference = `dep_${userId}_${requestKey}`;
    return await ctx.db.insert('deposits', {
      userId,
      walletId,
      assetId,
      requestKey,
      reference,
      providerReference: `mock:${reference}`,
      provider: 'mock',
      environment: 'sandbox',
      simulated: true,
      paymentMethod: 'card',
      currency: 'USD',
      amountAtomic: '12345',
      status: 'succeeded',
      settlementVerified: false,
      ledgerCredited: true,
      createdAt: now - 1000,
      updatedAt: now,
      expiresAt: now + 30 * 60 * 1000,
      resolvedAt: now,
    });
  });
}

describe('activity feed', () => {
  it('scopes financial activity to the authenticated investor', async () => {
    const t = createTest();
    const firstInvestor = await seedUser(t, 'first@example.invalid', 'investor', 'a');
    const secondInvestor = await seedUser(t, 'second@example.invalid', 'investor', 'b');

    const assetId = await t.run(async (ctx) => {
      const now = Date.now();
      return await ctx.db.insert('walletAssets', {
        assetKey: 'activity-test-usd',
        symbol: 'USD_TEST',
        name: 'Activity test USD',
        networkKey: 'synthetic',
        assetReference: 'activity-test-usd',
        decimals: 2,
        status: 'enabled',
        createdAt: now,
        updatedAt: now,
      });
    });

    const firstDepositId = await seedDeposit(t, firstInvestor.userId, assetId, 'c');
    await seedDeposit(t, secondInvestor.userId, assetId, 'd');
    const firstCardDepositId = await seedFlutterwaveDeposit(t, firstInvestor.userId, assetId, 'h');
    const secondCardDepositId = await seedFlutterwaveDeposit(t, secondInvestor.userId, assetId, 'i');

    const response = await firstInvestor.client.query(api.activity.list, {
      category: 'all',
      limit: 30,
    });

    expect(response).not.toBeNull();
    expect(response?.items.some((item) => item.id === `deposit:${firstDepositId}`)).toBe(true);
    expect(response?.items.some((item) => item.id === `card-deposit:${firstCardDepositId}`)).toBe(true);
    expect(response?.items.some((item) => item.id === `card-deposit:${secondCardDepositId}`)).toBe(false);
    expect(response?.items.some((item) => item.reference?.includes(secondInvestor.userId))).toBe(false);

    const deposits = await firstInvestor.client.query(api.activity.list, {
      category: 'deposits',
      limit: 30,
    });

    expect(deposits?.items).toHaveLength(2);
    expect(deposits?.items.find((item) => item.id === `deposit:${firstDepositId}`)).toMatchObject({
      category: 'deposits',
      amountAtomic: '12345',
      currency: 'USD',
      status: 'completed',
    });
    expect(deposits?.items.find((item) => item.id === `card-deposit:${firstCardDepositId}`)).toMatchObject({
      category: 'deposits',
      title: 'USD card deposit',
      description: 'Card payment verified and credited to your USD wallet.',
      amountAtomic: '24500',
      currency: 'USD',
      status: 'completed',
      direction: 'credit',
      reference: expect.stringContaining('netro_'),
    });
  });

  it('provides a financial-only wallet preview and an administrator-wide feed', async () => {
    const t = createTest();
    const investor = await seedUser(t, 'investor@example.invalid', 'investor', 'e');
    const admin = await seedUser(t, 'admin@example.invalid', 'admin', 'f');

    const assetId = await t.run(async (ctx) => {
      const now = Date.now();
      return await ctx.db.insert('walletAssets', {
        assetKey: 'activity-admin-test-usd',
        symbol: 'USD_TEST',
        name: 'Activity admin test USD',
        networkKey: 'synthetic',
        assetReference: 'activity-admin-test-usd',
        decimals: 2,
        status: 'enabled',
        createdAt: now,
        updatedAt: now,
      });
    });

    await seedDeposit(t, investor.userId, assetId, 'g');
    const cardDepositId = await seedFlutterwaveDeposit(t, investor.userId, assetId, 'j');

    const walletFeed = await investor.client.query(api.activity.list, {
      category: 'financial',
      limit: 20,
    });
    expect(walletFeed?.items.length).toBeGreaterThan(0);
    expect(walletFeed?.items.every((item) => item.category !== 'account')).toBe(true);

    const adminFeed = await admin.client.query(api.activity.adminList, {
      category: 'all',
      limit: 30,
    });
    expect(adminFeed?.items.some((item) => item.category === 'deposits')).toBe(true);
    expect(adminFeed?.items.some((item) => item.id === `card-deposit:${cardDepositId}` && item.investor?.email === 'investor@example.invalid')).toBe(true);
  });
});
