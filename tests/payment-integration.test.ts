/// <reference types="vite/client" />

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import { api, internal } from '../convex/_generated/api';

import type { Id } from '../convex/_generated/dataModel';

import { parseAtomic } from '../convex/wallet/amounts';

const modules = import.meta.glob([
  '../convex/**/*.{ts,js}',
  '!../convex/**/*.d.ts',
]);

const ISSUER = 'https://netro-test.example.invalid';

/* ENVIRONMENT */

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

/* TEST HELPERS */

function createTest() {
  return convexTest(schema, modules);
}

type TestContext = ReturnType<typeof createTest>;

async function seedInvestor(
  t: TestContext,
  email: string,
  tokenCharacter: string,
) {
  const identity = await t.run(async (ctx) => {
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

    return { userId, sessionId };
  });

  const client = t.withIdentity({
    issuer: ISSUER,
    subject: identity.userId,
    sid: identity.sessionId,
  });

  const wallet = await client.mutation(api.wallet.usd.prepare, {});

  return {
    ...identity,
    client,
    walletId: wallet.walletId,
  };
}

type Investor = Awaited<ReturnType<typeof seedInvestor>>;

async function setup() {
  const t = createTest();

  const testAsset = await t.mutation(
    internal.wallet.assets.initializeDevelopmentAsset,
    {},
  );

  const ngnAsset = await t.mutation(
    internal.wallet.fiat.initializeSandboxAsset,
    {},
  );

  const usdAsset = await t.mutation(
    internal.wallet.usd.initializeSandboxAsset,
    {},
  );

  const alice = await seedInvestor(t, 'alice@example.invalid', 'a');

  const bob = await seedInvestor(t, 'bob@example.invalid', 'b');

  // Prepare legacy NGN accounts to test currency isolation.

  await alice.client.mutation(api.wallet.fiat.prepare, {});

  return {
    t,
    alice,
    bob,
    testAsset,
    ngnAsset,
    usdAsset,
  };
}

function requestKey(index: number) {
  return index.toString(16).padStart(32, '0');
}

async function createDeposit(
  investor: Investor,
  amount: string,
  index: number,
) {
  const result = await investor.client.mutation(api.payments.deposits.create, {
    amount,
    requestKey: requestKey(index),
  });

  return result.deposit;
}

type TestDeposit = Awaited<ReturnType<typeof createDeposit>>;

async function availableBalance(investor: Investor) {
  const wallet = await investor.client.query(api.wallet.usd.current, {});

  if (!wallet?.balances) {
    throw new Error('Test wallet unavailable.');
  }

  return wallet.balances.availableAtomic;
}

async function prepareSettlement(
  t: TestContext,
  deposit: TestDeposit,
  reference: string,
  amountAtomic: string,
) {
  await t.mutation(internal.payments.deposits.resolve, {
    depositId: deposit.id,
    outcome: 'succeeded',
  });

  await t.mutation(internal.payments.verification.verify, {
    depositId: deposit.id,
  });

  await t.mutation(internal.payments.settlement.recordStatement, {
    providerReference: `mock:${deposit.reference}`,

    settlementReference: `mock-settle:${reference}`,

    currency: 'USD',
    amountAtomic,
  });
}

async function reconcile(t: TestContext, depositId: Id<'deposits'>) {
  return await t.mutation(internal.payments.settlement.reconcile, {
    depositId,
  });
}

async function readAccountingState(t: TestContext) {
  return await t.run(async (ctx) => ({
    deposits: await ctx.db.query('deposits').collect(),

    receipts: await ctx.db.query('mockPaymentReceipts').collect(),

    verifications: await ctx.db.query('paymentVerifications').collect(),

    statements: await ctx.db.query('mockSettlementStatements').collect(),

    reconciliations: await ctx.db.query('settlementReconciliations').collect(),

    transactions: await ctx.db.query('ledgerTransactions').collect(),

    postings: await ctx.db.query('ledgerPostings').collect(),

    accounts: await ctx.db.query('ledgerAccounts').collect(),

    notifications: await ctx.db.query('notifications').collect(),
  }));
}

/* COMPLETE DEPOSIT LIFECYCLE */

describe('Complete deposit lifecycle', () => {
  it('credits only after successful reconciliation', async () => {
    const { t, alice } = await setup();

    const deposit = await createDeposit(alice, '500.25', 1);

    expect(deposit.status).toBe('pending');
    expect(await availableBalance(alice)).toBe('0');

    await t.mutation(internal.payments.deposits.resolve, {
      depositId: deposit.id,
      outcome: 'succeeded',
    });

    expect(await availableBalance(alice)).toBe('0');

    await t.mutation(internal.payments.verification.verify, {
      depositId: deposit.id,
    });

    expect(await availableBalance(alice)).toBe('0');

    await t.mutation(internal.payments.settlement.recordStatement, {
      providerReference: `mock:${deposit.reference}`,

      settlementReference: 'mock-settle:lifecycle-1',

      currency: 'USD',
      amountAtomic: '50025',
    });

    expect(await availableBalance(alice)).toBe('0');

    const result = await reconcile(t, deposit.id);

    expect(result).toMatchObject({
      ledgerCredited: true,
      newlyCredited: true,
      amountAtomic: '50025',

      simulated: true,
      realSettlementVerified: false,
    });

    expect(await availableBalance(alice)).toBe('50025');

    const current = await alice.client.query(api.payments.deposits.get, {
      depositId: deposit.id,
    });

    expect(current).toMatchObject({
      status: 'succeeded',
      ledgerCredited: true,
      settlementVerified: false,
      simulated: true,
    });

    const state = await readAccountingState(t);

    expect(state.deposits).toHaveLength(1);
    expect(state.receipts).toHaveLength(1);
    expect(state.verifications).toHaveLength(1);
    expect(state.statements).toHaveLength(1);
    expect(state.reconciliations).toHaveLength(1);
    expect(state.transactions).toHaveLength(1);
    expect(state.postings).toHaveLength(2);
    expect(state.notifications).toHaveLength(1);
  });
});

/* MULTIPLE DEPOSITS AND CURRENCY ISOLATION */

describe('Cumulative USD accounting', () => {
  it('maintains exact balances across separate investors', async () => {
    const { t, alice, bob, usdAsset } = await setup();

    const before = await readAccountingState(t);

    const aliceFirst = await createDeposit(alice, '250.50', 1);

    const aliceSecond = await createDeposit(alice, '749.50', 2);

    const bobFirst = await createDeposit(bob, '125.75', 1);

    await prepareSettlement(t, aliceFirst, 'alice-first', '25050');

    await prepareSettlement(t, aliceSecond, 'alice-second', '74950');

    await prepareSettlement(t, bobFirst, 'bob-first', '12575');

    await reconcile(t, aliceFirst.id);
    await reconcile(t, aliceSecond.id);
    await reconcile(t, bobFirst.id);

    expect(await availableBalance(alice)).toBe('100000');
    expect(await availableBalance(bob)).toBe('12575');

    const state = await readAccountingState(t);

    expect(state.transactions).toHaveLength(3);
    expect(state.postings).toHaveLength(6);
    expect(state.notifications).toHaveLength(3);

    /* Confirm global double-entry accounting. */

    const debits = state.postings
      .filter((posting) => posting.side === 'debit')
      .reduce(
        (total, posting) => total + parseAtomic(posting.amountAtomic),
        BigInt(0),
      );

    const credits = state.postings
      .filter((posting) => posting.side === 'credit')
      .reduce(
        (total, posting) => total + parseAtomic(posting.amountAtomic),
        BigInt(0),
      );

    expect(debits.toString()).toBe('112575');
    expect(credits).toBe(debits);

    /* Confirm simulated custody balance. */

    const custody = state.accounts.find(
      (account) =>
        account.assetId === usdAsset.assetId &&
        account.kind === 'platform_custody',
    );

    expect(custody?.balanceAtomic).toBe('112575');

    /* Confirm other assets were not modified. */

    expect(
      state.accounts.filter((account) => account.assetId !== usdAsset.assetId),
    ).toEqual(
      before.accounts.filter((account) => account.assetId !== usdAsset.assetId),
    );

    /* Confirm deposit history isolation. */

    const aliceHistory = await alice.client.query(
      api.payments.deposits.list,
      {},
    );

    const bobHistory = await bob.client.query(api.payments.deposits.list, {});

    expect(aliceHistory).toHaveLength(2);
    expect(bobHistory).toHaveLength(1);

    expect(
      await bob.client.query(api.payments.deposits.get, {
        depositId: aliceFirst.id,
      }),
    ).toBeNull();
  });
});

/* CONCURRENT RETRIES */

describe('Deposit idempotency', () => {
  it('returns one deposit for concurrent identical requests', async () => {
    const { t, alice } = await setup();

    const request = {
      amount: '500.00',
      requestKey: requestKey(1),
    };

    const results = await Promise.all(
      Array.from({ length: 3 }, () =>
        alice.client.mutation(api.payments.deposits.create, request),
      ),
    );

    expect(new Set(results.map((result) => result.deposit.id)).size).toBe(1);

    expect(results.filter((result) => result.created)).toHaveLength(1);

    const state = await readAccountingState(t);

    expect(state.deposits).toHaveLength(1);
    expect(state.transactions).toHaveLength(0);
  });

  it('credits one transaction for concurrent reconciliation retries', async () => {
    const { t, alice } = await setup();

    const deposit = await createDeposit(alice, '500.00', 1);

    await prepareSettlement(t, deposit, 'concurrent-credit', '50000');

    const results = await Promise.all(
      Array.from({ length: 3 }, () => reconcile(t, deposit.id)),
    );

    expect(results.filter((result) => result.newlyCredited)).toHaveLength(1);

    expect(
      new Set(results.map((result) => result.ledgerTransactionId)).size,
    ).toBe(1);

    expect(await availableBalance(alice)).toBe('50000');

    const state = await readAccountingState(t);

    expect(state.reconciliations).toHaveLength(1);
    expect(state.transactions).toHaveLength(1);
    expect(state.postings).toHaveLength(2);
    expect(state.notifications).toHaveLength(1);
  });
});

/* UNSUCCESSFUL PAYMENTS */

describe('Unsuccessful deposit protection', () => {
  it.each(['declined', 'cancelled', 'expired'] as const)(
    'never credits a %s payment',
    async (outcome) => {
      const { t, alice } = await setup();

      const deposit = await createDeposit(alice, '500.00', 1);

      if (outcome === 'expired') {
        // Modify time only inside the isolated test database.

        await t.run(async (ctx) => {
          const now = Date.now();

          await ctx.db.patch(deposit.id, {
            createdAt: now - 1801000,
            expiresAt: now - 1000,
          });
        });
      }

      await t.mutation(internal.payments.deposits.resolve, {
        depositId: deposit.id,
        outcome,
      });

      const verified = await t.mutation(internal.payments.verification.verify, {
        depositId: deposit.id,
      });

      expect(verified.eligibleForSimulatedSettlement).toBe(false);

      await t.mutation(internal.payments.settlement.recordStatement, {
        providerReference: `mock:${deposit.reference}`,

        settlementReference: 'mock-settle:invalid-outcome',

        currency: 'USD',
        amountAtomic: '50000',
      });

      await expect(reconcile(t, deposit.id)).rejects.toThrow();

      expect(await availableBalance(alice)).toBe('0');

      const state = await readAccountingState(t);

      expect(state.transactions).toHaveLength(0);
      expect(state.postings).toHaveLength(0);
      expect(state.notifications).toHaveLength(0);
      expect(state.reconciliations).toHaveLength(0);
    },
  );

  it('rejects an incorrect settlement amount', async () => {
    const { t, alice } = await setup();

    const deposit = await createDeposit(alice, '500.00', 1);

    await prepareSettlement(t, deposit, 'incorrect-amount', '49900');

    await expect(reconcile(t, deposit.id)).rejects.toThrow();

    expect(await availableBalance(alice)).toBe('0');

    const state = await readAccountingState(t);

    expect(state.transactions).toHaveLength(0);
    expect(state.reconciliations).toHaveLength(0);
    expect(state.notifications).toHaveLength(0);
  });
});

/* SECURITY AND ACCESS CONTROL */

describe('Deposit access control', () => {
  it('denies access after session revocation', async () => {
    const { t, alice } = await setup();

    const deposit = await createDeposit(alice, '100.00', 1);

    await t.run(async (ctx) => {
      await ctx.db.patch(alice.sessionId, {
        revokedAt: Date.now(),
        revocationReason: 'security',
      });
    });

    expect(
      await alice.client.query(api.payments.deposits.get, {
        depositId: deposit.id,
      }),
    ).toBeNull();

    expect(await alice.client.query(api.payments.deposits.list, {})).toBeNull();

    await expect(
      alice.client.mutation(api.payments.deposits.create, {
        amount: '200.00',
        requestKey: requestKey(2),
      }),
    ).rejects.toThrow();
  });

  it('blocks credit when live payment mode is enabled', async () => {
    const { t, alice } = await setup();

    const deposit = await createDeposit(alice, '500.00', 1);

    await prepareSettlement(t, deposit, 'live-mode-block', '50000');

    vi.stubEnv('PAYMENT_LIVE_ENABLED', 'true');

    await expect(reconcile(t, deposit.id)).rejects.toThrow();

    expect(await availableBalance(alice)).toBe('0');

    const state = await readAccountingState(t);

    expect(state.transactions).toHaveLength(0);
  });

  it('credits only after the credit feature is enabled', async () => {
    const { t, alice } = await setup();

    const deposit = await createDeposit(alice, '500.00', 1);

    await prepareSettlement(t, deposit, 'feature-flag-test', '50000');

    vi.stubEnv('PAYMENT_DEV_LEDGER_CREDIT_ENABLED', 'false');

    const first = await reconcile(t, deposit.id);

    expect(first.ledgerCredited).toBe(false);
    expect(await availableBalance(alice)).toBe('0');

    vi.stubEnv('PAYMENT_DEV_LEDGER_CREDIT_ENABLED', 'true');

    const second = await reconcile(t, deposit.id);

    expect(second).toMatchObject({
      created: false,
      reconciliationId: first.reconciliationId,

      ledgerCredited: true,
      newlyCredited: true,
    });

    expect(await availableBalance(alice)).toBe('50000');
  });
});

/* NOTIFICATION INTEGRATION */

describe('Deposit notification lifecycle', () => {
  it('delivers one private notification and preserves read status', async () => {
    const { t, alice, bob } = await setup();

    const deposit = await createDeposit(alice, '500.00', 1);

    await prepareSettlement(t, deposit, 'notification-test', '50000');

    await reconcile(t, deposit.id);

    const inbox = await alice.client.query(api.notifications.inbox.list, {
      filter: 'platform',
    });

    const notification = inbox?.items.find(
      (item) => item.title === 'Test deposit credited',
    );

    expect(notification).toBeDefined();

    if (!notification) {
      throw new Error('Credit notification unavailable.');
    }

    expect(notification.message).toContain('$500.00');
    expect(notification.readAt).toBeNull();

    expect(
      await bob.client.query(api.notifications.inbox.list, {
        filter: 'platform',
      }),
    ).toMatchObject({
      items: [],
    });

    await expect(
      bob.client.mutation(api.notifications.inbox.setRead, {
        notificationId: notification.id,
        read: true,
      }),
    ).rejects.toThrow();

    await alice.client.mutation(api.notifications.inbox.setRead, {
      notificationId: notification.id,
      read: true,
    });

    // Retry the credited deposit after reading its notification.

    const retry = await reconcile(t, deposit.id);

    expect(retry.newlyCredited).toBe(false);

    const after = await alice.client.query(api.notifications.inbox.list, {
      filter: 'platform',
    });

    expect(after?.items).toHaveLength(1);
    expect(after?.items[0].id).toBe(notification.id);
    expect(after?.items[0].readAt).not.toBeNull();

    expect(await availableBalance(alice)).toBe('50000');
  });
});
