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
  vi.stubEnv('PAYMENT_PROVIDER', 'flutterwave');
  vi.stubEnv('PAYMENT_ENVIRONMENT', 'sandbox');
  vi.stubEnv('PAYMENT_DEV_ENABLED', 'true');
  vi.stubEnv('PAYMENT_LIVE_ENABLED', 'false');
  vi.stubEnv('FLW_PUBLIC_KEY', 'FLWPUBK_TEST-netro');
  vi.stubEnv('FLW_SECRET_KEY', 'FLWSECK_TEST-netro');
  vi.stubEnv('FLW_SECRET_HASH', 'netro-test-webhook-secret-hash');
});
afterEach(() => vi.unstubAllEnvs());

async function seedInvestor(t: TestContext) {
  const identity = await t.run(async (ctx) => {
    const now = Date.now();
    const userId = await ctx.db.insert('users', {
      email: 'investor@example.invalid',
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
  return t.withIdentity({
    issuer: ISSUER,
    subject: identity.userId,
    sid: identity.sessionId,
  });
}

async function setup() {
  const t = createTest();
  await t.mutation(internal.wallet.assets.initializeDevelopmentAsset, {});
  await t.mutation(internal.wallet.usd.initializeSandboxAsset, {});
  const investor = await seedInvestor(t);
  await investor.mutation(api.wallet.usd.prepare, {});
  return { t, investor };
}

const request = {
  amount: '125.50',
  requestKey: '00000000000000000000000000000001',
};

describe('Flutterwave USD sandbox deposits', () => {
  it('exposes USD Inline configuration without exposing the secret key', async () => {
    const { investor } = await setup();
    const config = await investor.query(api.payments.flutterwave.configuration, {});
    expect(config).toMatchObject({
      enabled: true,
      provider: 'flutterwave',
      environment: 'sandbox',
      currency: 'USD',
      simulated: true,
      livePaymentsEnabled: false,
    });
    expect(config?.publicKey).toBe('FLWPUBK_TEST-netro');
    expect(JSON.stringify(config)).not.toContain('FLWSECK_TEST');
  });

  it('creates an idempotent USD deposit with a Flutterwave reference', async () => {
    const { t, investor } = await setup();
    const first = await investor.mutation(api.payments.flutterwave.create, request);
    const retry = await investor.mutation(api.payments.flutterwave.create, request);

    expect(first.created).toBe(true);
    expect(first.payloadHash).toMatch(/^[a-f0-9]{64}$/);
    expect(retry.created).toBe(false);
    expect(retry.deposit).toEqual(first.deposit);
    expect(first.deposit).toMatchObject({
      amountAtomic: '12550',
      currency: 'USD',
      status: 'pending',
      provider: 'flutterwave',
      environment: 'sandbox',
      simulated: true,
      paymentVerified: false,
      ledgerCredited: false,
    });
    const records = await t.run((ctx) => ctx.db.query('flutterwaveDeposits').collect());
    expect(records).toHaveLength(1);
  });

  it('credits once after verified USD data and rejects duplicate credits', async () => {
    const { t, investor } = await setup();
    const created = await investor.mutation(api.payments.flutterwave.create, request);
    const verification = {
      transactionId: '90012345',
      txRef: created.deposit.txRef,
      currency: 'USD',
      paidAmountAtomic: '12550',
      flwRef: 'FLW-TEST-REFERENCE',
      verifiedAt: Date.now(),
      source: 'webhook' as const,
    };
    const first = await t.mutation(
      internal.payments.flutterwave.recordVerifiedPayment,
      verification,
    );
    const retry = await t.mutation(
      internal.payments.flutterwave.recordVerifiedPayment,
      verification,
    );
    expect(first).toMatchObject({ status: 'succeeded', credited: true, duplicate: false });
    expect(retry).toMatchObject({ status: 'succeeded', credited: false, duplicate: true });

    const wallet = await investor.query(api.wallet.usd.current, {});
    expect(wallet?.balances?.availableAtomic).toBe('12550');
    const state = await t.run(async (ctx) => ({
      transactions: await ctx.db.query('ledgerTransactions').collect(),
      postings: await ctx.db.query('ledgerPostings').collect(),
      notifications: await ctx.db.query('notifications').collect(),
    }));
    expect(state.transactions).toHaveLength(1);
    expect(state.postings).toHaveLength(2);
    expect(state.notifications).toHaveLength(1);
  });

  it('does not credit mismatched currency and sends the deposit to review', async () => {
    const { t, investor } = await setup();
    const created = await investor.mutation(api.payments.flutterwave.create, request);
    const result = await t.mutation(
      internal.payments.flutterwave.recordVerifiedPayment,
      {
        transactionId: '90012346',
        txRef: created.deposit.txRef,
        currency: 'NGN',
        paidAmountAtomic: '12550',
        flwRef: 'FLW-TEST-REFERENCE-2',
        verifiedAt: Date.now(),
        source: 'webhook',
      },
    );
    expect(result).toMatchObject({ status: 'review_required', credited: false });
    const wallet = await investor.query(api.wallet.usd.current, {});
    expect(wallet?.balances?.availableAtomic).toBe('0');
  });

  it('keeps live payments disabled', async () => {
    const { investor } = await setup();
    vi.stubEnv('PAYMENT_ENVIRONMENT', 'live');
    vi.stubEnv('PAYMENT_LIVE_ENABLED', 'true');
    const config = await investor.query(api.payments.flutterwave.configuration, {});
    expect(config?.enabled).toBe(false);
    expect(config?.livePaymentsEnabled).toBe(false);
  });
});
