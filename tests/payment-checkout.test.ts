/// <reference types="vite/client" />

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import { api } from '../convex/_generated/api';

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

  vi.stubEnv('PAYMENT_PROVIDER', 'mock');
  vi.stubEnv('PAYMENT_ENVIRONMENT', 'sandbox');
  vi.stubEnv('PAYMENT_DEV_ENABLED', 'true');
  vi.stubEnv('PAYMENT_LIVE_ENABLED', 'false');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function seedInvestor(t: TestContext, verified = true) {
  const result = await t.run(async (ctx) => {
    const now = Date.now();

    const userId = await ctx.db.insert('users', {
      email: 'alice@example.invalid',

      role: 'investor',
      status: 'active',

      emailVerifiedAt: verified ? now - 1000 : 0,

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

  return {
    ...result,

    investor: t.withIdentity({
      issuer: ISSUER,
      subject: result.userId,
      sid: result.sessionId,
    }),
  };
}

describe('Sandbox checkout configuration', () => {
  it('does not expose configuration anonymously', async () => {
    const t = createTest();

    expect(await t.query(api.payments.checkout.configuration, {})).toBeNull();
  });

  it('returns the supported USD configuration', async () => {
    const t = createTest();

    const { investor, userId } = await seedInvestor(t);

    const config = await investor.query(
      api.payments.checkout.configuration,
      {},
    );

    expect(config).toEqual({
      investorId: userId,

      enabled: true,
      emailVerified: true,

      developmentOnly: true,
      simulated: true,

      livePaymentsEnabled: false,

      provider: 'mock',
      environment: 'sandbox',
      currency: 'USD',

      minimumAmountAtomic: '100',
      maximumAmountAtomic: '1000000',
    });
  });

  it('reports unverified email addresses', async () => {
    const t = createTest();

    const { investor } = await seedInvestor(t, false);

    expect(
      await investor.query(api.payments.checkout.configuration, {}),
    ).toMatchObject({
      emailVerified: false,
      livePaymentsEnabled: false,
    });
  });

  it.each([
    ['PAYMENT_PROVIDER', 'squad'],
    ['PAYMENT_ENVIRONMENT', 'production'],
    ['PAYMENT_DEV_ENABLED', 'false'],
    ['PAYMENT_LIVE_ENABLED', 'true'],
    ['WALLET_DEV_FIAT_ENABLED', 'false'],
  ])(
    'disables checkout with incompatible %s configuration',
    async (key, value) => {
      const t = createTest();

      const { investor } = await seedInvestor(t);

      vi.stubEnv(key, value);

      expect(
        await investor.query(api.payments.checkout.configuration, {}),
      ).toMatchObject({
        enabled: false,
        livePaymentsEnabled: false,
      });
    },
  );

  it('rejects revoked sessions', async () => {
    const t = createTest();

    const { investor, sessionId } = await seedInvestor(t);

    await t.run(async (ctx) => {
      await ctx.db.patch(sessionId, {
        revokedAt: Date.now(),
        revocationReason: 'security',
      });
    });

    expect(
      await investor.query(api.payments.checkout.configuration, {}),
    ).toBeNull();
  });
});
