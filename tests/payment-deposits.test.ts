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

  vi.stubEnv('PAYMENT_PROVIDER', 'mock');
  vi.stubEnv('PAYMENT_ENVIRONMENT', 'sandbox');
  vi.stubEnv('PAYMENT_DEV_ENABLED', 'true');
  vi.stubEnv('PAYMENT_LIVE_ENABLED', 'false');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/* TEST HELPERS */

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
  await t.mutation(internal.wallet.assets.initializeDevelopmentAsset, {});

  await t.mutation(internal.wallet.usd.initializeSandboxAsset, {});
}

async function setup() {
  const t = createTest();

  await initialize(t);

  const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

  const wallet = await investor.mutation(api.wallet.usd.prepare, {});

  return {
    t,
    investor,
    wallet,
  };
}

function requestKey(number: number) {
  return number.toString(16).padStart(32, '0');
}

const request = {
  amount: '500.00',
  requestKey: requestKey(1),
};

/* AUTHORIZATION */

describe('Deposit authorization', () => {
  it('denies anonymous access', async () => {
    const t = createTest();

    await initialize(t);

    expect(await t.query(api.payments.deposits.list, {})).toBeNull();

    await expect(
      t.mutation(api.payments.deposits.create, request),
    ).rejects.toThrow();
  });

  it('requires a prepared USD wallet', async () => {
    const t = createTest();

    await initialize(t);

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    await expect(
      investor.mutation(api.payments.deposits.create, request),
    ).rejects.toThrow();
  });

  it('rejects frozen wallets', async () => {
    const { t, investor, wallet } = await setup();

    await t.run(async (ctx) => {
      await ctx.db.patch(wallet.walletId, {
        status: 'frozen',
        frozenAt: Date.now(),
      });
    });

    await expect(
      investor.mutation(api.payments.deposits.create, request),
    ).rejects.toThrow();
  });

  it('rejects deposits when live mode is enabled', async () => {
    const { investor } = await setup();

    vi.stubEnv('PAYMENT_LIVE_ENABLED', 'true');

    await expect(
      investor.mutation(api.payments.deposits.create, request),
    ).rejects.toThrow();
  });
});

/* DEPOSIT CREATION */

describe('Deposit creation', () => {
  it('creates a pending USD deposit', async () => {
    const { investor } = await setup();

    const result = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    expect(result.created).toBe(true);

    expect(result.deposit).toMatchObject({
      amountAtomic: '50000',
      currency: 'USD',

      status: 'pending',

      provider: 'mock',
      environment: 'sandbox',

      simulated: true,
      settlementVerified: false,
      ledgerCredited: false,
    });

    expect(result.deposit.expiresAt - result.deposit.createdAt).toBe(
      30 * 60 * 1000,
    );
  });

  it('returns the same deposit when retried', async () => {
    const { t, investor } = await setup();

    const first = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    const retry = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    expect(retry.created).toBe(false);
    expect(retry.deposit).toEqual(first.deposit);

    const records = await t.run(async (ctx) =>
      ctx.db.query('deposits').collect(),
    );

    expect(records).toHaveLength(1);
  });

  it('rejects a reused key with another amount', async () => {
    const { investor } = await setup();

    await investor.mutation(api.payments.deposits.create, request);

    await expect(
      investor.mutation(api.payments.deposits.create, {
        ...request,
        amount: '750.00',
      }),
    ).rejects.toThrow();
  });

  it.each(['0', '0.99', '-500', '500.001', '1e3', '10000.01'])(
    'rejects invalid deposit amount %s',
    async (amount) => {
      const { investor } = await setup();

      await expect(
        investor.mutation(api.payments.deposits.create, {
          ...request,
          amount,
        }),
      ).rejects.toThrow();
    },
  );

  it('rejects invalid request keys', async () => {
    const { investor } = await setup();

    await expect(
      investor.mutation(api.payments.deposits.create, {
        ...request,
        requestKey: 'invalid-key',
      }),
    ).rejects.toThrow();
  });
});

/* INVESTOR ISOLATION */

describe('Deposit ownership', () => {
  it('does not expose another investor deposit', async () => {
    const { t, investor } = await setup();

    const bob = await seedInvestor(t, 'bob@example.invalid', 'b');

    await bob.mutation(api.wallet.usd.prepare, {});

    const result = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    expect(
      await bob.query(api.payments.deposits.get, {
        depositId: result.deposit.id,
      }),
    ).toBeNull();

    expect(await bob.query(api.payments.deposits.list, {})).toEqual([]);

    const bobDeposit = await bob.mutation(
      api.payments.deposits.create,
      request,
    );

    expect(bobDeposit.deposit.reference).not.toBe(result.deposit.reference);

    expect(
      await investor.query(api.payments.deposits.get, {
        depositId: result.deposit.id,
      }),
    ).toEqual(result.deposit);
  });
});

/* REQUEST LIMITS */

describe('Deposit request limits', () => {
  it('limits unexpired pending deposits to five', async () => {
    const { investor } = await setup();

    for (let index = 1; index <= 5; index++) {
      await investor.mutation(api.payments.deposits.create, {
        amount: '100.00',
        requestKey: requestKey(index),
      });
    }

    await expect(
      investor.mutation(api.payments.deposits.create, {
        amount: '100.00',
        requestKey: requestKey(6),
      }),
    ).rejects.toThrow('Too many pending');
  });

  it('limits new requests to twenty per hour', async () => {
    const { t, investor } = await setup();

    for (let index = 1; index <= 20; index++) {
      const created = await investor.mutation(api.payments.deposits.create, {
        amount: '100.00',
        requestKey: requestKey(index),
      });

      await t.mutation(internal.payments.deposits.resolve, {
        depositId: created.deposit.id,
        outcome: 'cancelled',
      });
    }

    await expect(
      investor.mutation(api.payments.deposits.create, {
        amount: '100.00',
        requestKey: requestKey(21),
      }),
    ).rejects.toThrow('Hourly deposit request limit');
  });
});

/* PAYMENT LIFECYCLE */

describe('Deposit resolution', () => {
  it.each(['succeeded', 'declined', 'cancelled'] as const)(
    'persists the %s outcome',
    async (outcome) => {
      const { t, investor } = await setup();

      const created = await investor.mutation(
        api.payments.deposits.create,
        request,
      );

      const result = await t.mutation(internal.payments.deposits.resolve, {
        depositId: created.deposit.id,
        outcome,
      });

      expect(result.changed).toBe(true);

      expect(result.deposit.status).toBe(outcome);
      expect(result.deposit.resolvedAt).not.toBeNull();

      const retry = await t.mutation(internal.payments.deposits.resolve, {
        depositId: created.deposit.id,
        outcome,
      });

      expect(retry.changed).toBe(false);
      expect(retry.deposit).toEqual(result.deposit);
    },
  );

  it('cannot change a terminal payment outcome', async () => {
    const { t, investor } = await setup();

    const created = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    await t.mutation(internal.payments.deposits.resolve, {
      depositId: created.deposit.id,
      outcome: 'declined',
    });

    await expect(
      t.mutation(internal.payments.deposits.resolve, {
        depositId: created.deposit.id,
        outcome: 'succeeded',
      }),
    ).rejects.toThrow();
  });

  it('rejects premature expiry', async () => {
    const { t, investor } = await setup();

    const created = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    await expect(
      t.mutation(internal.payments.deposits.resolve, {
        depositId: created.deposit.id,
        outcome: 'expired',
      }),
    ).rejects.toThrow();
  });

  it('rejects success after the deposit deadline', async () => {
    const { t, investor } = await setup();

    const created = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    // Move the deadline into the past inside
    // the isolated test database only.

    await t.run(async (ctx) => {
      const now = Date.now();

      await ctx.db.patch(created.deposit.id, {
        createdAt: now - 30 * 60 * 1000 - 1000,
        expiresAt: now - 1000,
      });
    });

    await expect(
      t.mutation(internal.payments.deposits.resolve, {
        depositId: created.deposit.id,
        outcome: 'succeeded',
      }),
    ).rejects.toThrow();

    const expired = await t.mutation(internal.payments.deposits.resolve, {
      depositId: created.deposit.id,
      outcome: 'expired',
    });

    expect(expired.deposit.status).toBe('expired');
  });

  it('rejects success when the wallet becomes frozen', async () => {
    const { t, investor, wallet } = await setup();

    const created = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    await t.run(async (ctx) => {
      await ctx.db.patch(wallet.walletId, {
        status: 'frozen',
        frozenAt: Date.now(),
      });
    });

    await expect(
      t.mutation(internal.payments.deposits.resolve, {
        depositId: created.deposit.id,
        outcome: 'succeeded',
      }),
    ).rejects.toThrow();
  });

  it('does not credit the wallet after simulated success', async () => {
    const { t, investor } = await setup();

    const before = await investor.query(api.wallet.usd.current, {});

    const created = await investor.mutation(
      api.payments.deposits.create,
      request,
    );

    const result = await t.mutation(internal.payments.deposits.resolve, {
      depositId: created.deposit.id,
      outcome: 'succeeded',
    });

    expect(result.deposit).toMatchObject({
      status: 'succeeded',
      settlementVerified: false,
      ledgerCredited: false,
    });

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
