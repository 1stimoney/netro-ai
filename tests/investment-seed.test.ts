/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function seedAdmin(t: TestContext) {
  const identity = await t.run(async (ctx) => {
    const now = Date.now();

    const userId = await ctx.db.insert('users', {
      email: 'admin@example.invalid',
      role: 'admin',
      status: 'active',
      emailVerifiedAt: now - 1000,
      profileCompleted: true,
      createdAt: now,
      updatedAt: now,
    });

    const sessionId = await ctx.db.insert('sessions', {
      userId,
      tokenHash: 'a'.repeat(64),
      createdAt: now,
      lastActiveAt: now,
      expiresAt: now + 60 * 60 * 1000,
    });

    return { userId, sessionId };
  });

  return t.withIdentity({
    issuer: ISSUER,
    subject: identity.userId,
    sid: identity.sessionId,
  });
}

describe('Investment sample seeder', () => {
  it('rejects calls without an authorized administrator session', async () => {
    const t = createTest();

    await expect(
      t.mutation(api.investments.seed.seedSample, {}),
    ).rejects.toThrow();
  });

  it('seeds all six drafts once and preserves administrator configuration on reruns', async () => {
    const t = createTest();
    const admin = await seedAdmin(t);

    const first = await admin.mutation(
      api.investments.seed.seedSample,
      {},
    );

    expect(first).toEqual({
      ok: true,
      created: 6,
      skipped: 0,
      total: 6,
    });

    const initialCatalogue = await admin.query(
      api.investments.catalog.adminList,
      {},
    );

    expect(initialCatalogue?.products).toHaveLength(6);
    expect(
      initialCatalogue?.products.every((product) =>
        product.status === 'draft' &&
        product.returnRateBps === 0 &&
        product.frequency === 'monthly' &&
        product.returnPeriods === 12 &&
        product.minimumInvestmentAtomic === '1000' &&
        product.maximumInvestmentAtomic === '1000000',
      ),
    ).toBe(true);

    const nvidia = initialCatalogue?.products.find(
      (product) => product.slug === 'nvidia-gpu-compute',
    );

    if (!nvidia) {
      throw new Error('Seeded NVIDIA test product was not found.');
    }

    await admin.mutation(api.investments.catalog.update, {
      productId: nvidia._id,
      name: nvidia.name,
      brand: nvidia.brand,
      category: nvidia.category,
      description: nvidia.description,
      disclosure: nvidia.disclosure,
      minimumInvestment: '10.00',
      maximumInvestment: '10000.00',
      returnRatePercent: '1.50',
      frequency: 'daily',
      returnPeriods: 12,
      offeringClosesAt: Date.now() - 1000,
      status: 'active',
    });

    const closeResult = await t.mutation(
      internal.investments.catalog.closeExpiredOfferings,
      {},
    );
    expect(closeResult.closed).toBe(1);

    const second = await admin.mutation(
      api.investments.seed.seedSample,
      {},
    );

    expect(second).toEqual({
      ok: true,
      created: 0,
      skipped: 6,
      total: 6,
    });

    const finalCatalogue = await admin.query(
      api.investments.catalog.adminList,
      {},
    );

    const configuredNvidia = finalCatalogue?.products.find(
      (product) => product.slug === 'nvidia-gpu-compute',
    );

    expect(configuredNvidia).toMatchObject({
      status: 'closed',
      returnRateBps: 150,
      frequency: 'daily',
      returnPeriods: 12,
    });

    const records = await t.run((ctx) =>
      ctx.db.query('investmentProducts').collect(),
    );

    expect(records).toHaveLength(6);
  });
});
