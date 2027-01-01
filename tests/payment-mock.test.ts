/// <reference types="vite/client" />

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import { internal } from '../convex/_generated/api';

import {
  createMockPayment,
  resolveMockPayment,
  isMockPaymentEnabled,
  validateMockPaymentRequest,
  type MockPaymentRequest,
} from '../convex/payments/mock';

const modules = import.meta.glob([
  '../convex/**/*.{ts,js}',
  '!../convex/**/*.d.ts',
]);

const request: MockPaymentRequest = {
  reference: 'test-deposit-001',

  currency: 'USD',

  amountAtomic: '50000',
};

beforeEach(() => {
  vi.stubEnv('AUTH_SESSION_PREVIEW_ENABLED', 'true');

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

/* ENVIRONMENT RESTRICTIONS */

describe('Mock payment configuration', () => {
  it('enables explicitly configured sandbox payments', () => {
    expect(isMockPaymentEnabled()).toBe(true);
  });

  it.each([
    ['PAYMENT_PROVIDER', 'squad'],
    ['PAYMENT_ENVIRONMENT', 'production'],
    ['PAYMENT_DEV_ENABLED', 'false'],
    ['PAYMENT_LIVE_ENABLED', 'true'],
    ['AUTH_SESSION_PREVIEW_ENABLED', 'false'],
    ['WALLET_DEV_PROVISIONING_ENABLED', 'false'],
    ['WALLET_DEV_FIAT_ENABLED', 'false'],
  ])('rejects incompatible configuration: %s', (key, value) => {
    vi.stubEnv(key, value);

    expect(isMockPaymentEnabled()).toBe(false);

    expect(() => createMockPayment(request)).toThrow();
  });

  it('rejects a missing live-payment restriction', () => {
    vi.stubEnv('PAYMENT_LIVE_ENABLED', undefined);

    expect(isMockPaymentEnabled()).toBe(false);
  });
});

/* AMOUNT VALIDATION */

describe('Mock payment validation', () => {
  it.each(['100', '25050', '50000', '1000000'])(
    'accepts valid cent amount %s',
    (amountAtomic) => {
      expect(() =>
        validateMockPaymentRequest({
          ...request,
          amountAtomic,
        }),
      ).not.toThrow();
    },
  );

  it.each([
    '',
    '0',
    '99',
    '-100',
    '0100',
    '100.25',
    '1e5',
    ' 50000 ',
    '1000001',
  ])('rejects invalid cent amount %s', (amountAtomic) => {
    expect(() =>
      createMockPayment({
        ...request,
        amountAtomic,
      }),
    ).toThrow();
  });

  it.each([
    '',
    ' invalid',
    'invalid ',
    'invalid/reference',
    'invalid.reference',
    'a'.repeat(81),
  ])('rejects invalid payment references', (reference) => {
    expect(() =>
      createMockPayment({
        ...request,
        reference,
      }),
    ).toThrow();
  });
});

/* PAYMENT LIFECYCLE */

describe('Mock payment lifecycle', () => {
  it('creates a pending simulated payment', () => {
    const payment = createMockPayment(request);

    expect(payment).toEqual({
      ...request,

      provider: 'mock',
      environment: 'sandbox',

      providerReference: 'mock:test-deposit-001',

      status: 'pending',

      simulated: true,
    });
  });

  it.each([
    'succeeded',
    'declined',
    'pending',
    'cancelled',
    'expired',
  ] as const)('simulates the %s outcome', (outcome) => {
    const payment = createMockPayment(request);

    const result = resolveMockPayment(payment, outcome);

    expect(result).toMatchObject({
      ...request,

      status: outcome,

      simulated: true,
    });

    // Original payment remains unchanged.

    expect(payment.status).toBe('pending');
  });

  it('returns identical results on repeated resolution', () => {
    const payment = createMockPayment(request);

    const completed = resolveMockPayment(payment, 'succeeded');

    const retry = resolveMockPayment(completed, 'succeeded');

    expect(retry).toEqual(completed);
  });

  it('rejects changes to completed payments', () => {
    const payment = resolveMockPayment(createMockPayment(request), 'succeeded');

    expect(() => resolveMockPayment(payment, 'declined')).toThrow();
  });

  it('rejects changing a declined payment to success', () => {
    const payment = resolveMockPayment(createMockPayment(request), 'declined');

    expect(() => resolveMockPayment(payment, 'succeeded')).toThrow();
  });

  it('rejects an inconsistent provider reference', () => {
    const payment = createMockPayment(request);

    expect(() =>
      resolveMockPayment(
        {
          ...payment,

          providerReference: 'mock:another-payment',
        },
        'succeeded',
      ),
    ).toThrow();
  });

  it('rejects resolution after the provider is disabled', () => {
    const payment = createMockPayment(request);

    vi.stubEnv('PAYMENT_DEV_ENABLED', 'false');

    expect(() => resolveMockPayment(payment, 'succeeded')).toThrow();
  });
});

/* INTERNAL DIAGNOSTICS */

describe('Payment diagnostics', () => {
  it('does not create wallets or ledger transactions', async () => {
    const t = convexTest(schema, modules);

    const result = await t.query(internal.payments.diagnostics.simulate, {
      reference: 'test-diagnostics-001',

      amountAtomic: '50000',

      outcome: 'succeeded',
    });

    expect(result).toMatchObject({
      developmentOnly: true,

      simulated: true,

      settlementVerified: false,

      initial: {
        status: 'pending',
      },

      result: {
        status: 'succeeded',
      },
    });

    const state = await t.run(async (ctx) => ({
      wallets: await ctx.db.query('wallets').collect(),

      accounts: await ctx.db.query('ledgerAccounts').collect(),

      transactions: await ctx.db.query('ledgerTransactions').collect(),

      postings: await ctx.db.query('ledgerPostings').collect(),
    }));

    expect(state.wallets).toHaveLength(0);
    expect(state.accounts).toHaveLength(0);
    expect(state.transactions).toHaveLength(0);
    expect(state.postings).toHaveLength(0);
  });
});
