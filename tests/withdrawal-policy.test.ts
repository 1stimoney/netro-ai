import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  WITHDRAWAL_POLICY,
  canInvestorCancelWithdrawal,
  isAllowedWithdrawalTransition,
  isMockWithdrawalEnabled,
  isTerminalWithdrawalStatus,
  parseWithdrawalAmount,
  validateWithdrawalAmountAtomic,
  validateWithdrawalRequestKey,
} from '../convex/withdrawals/policy';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('USD_TEST withdrawal amount policy', () => {
  it('parses USD amounts to exact cents', () => {
    expect(parseWithdrawalAmount('1.00')).toBe('100');
    expect(parseWithdrawalAmount('12.34')).toBe('1234');
    expect(parseWithdrawalAmount('10000.00')).toBe('1000000');
  });

  it('rejects amounts below the minimum', () => {
    expect(() => parseWithdrawalAmount('0.99')).toThrow(
      'Withdrawal amount is below the sandbox minimum.',
    );
    expect(() => parseWithdrawalAmount('0.00')).toThrow();
  });

  it('rejects amounts above the sandbox maximum', () => {
    expect(() => parseWithdrawalAmount('10000.01')).toThrow(
      'Withdrawal amount exceeds the sandbox maximum.',
    );
  });

  it('rejects invalid precision and malformed amounts', () => {
    expect(() => parseWithdrawalAmount('1.001')).toThrow();
    expect(() => parseWithdrawalAmount('-1.00')).toThrow();
    expect(() => parseWithdrawalAmount('1e3')).toThrow();
    expect(() => parseWithdrawalAmount(' 1.00')).toThrow();
    expect(() => parseWithdrawalAmount('')).toThrow();
  });

  it('validates atomic amounts without rounding', () => {
    expect(validateWithdrawalAmountAtomic('100')).toBe('100');
    expect(validateWithdrawalAmountAtomic('1000000')).toBe('1000000');

    expect(() => validateWithdrawalAmountAtomic('99')).toThrow();
    expect(() => validateWithdrawalAmountAtomic('1000001')).toThrow();
    expect(() => validateWithdrawalAmountAtomic('0100')).toThrow();
    expect(() => validateWithdrawalAmountAtomic('1.00')).toThrow();
  });

  it('keeps production payouts and fees disabled', () => {
    expect(WITHDRAWAL_POLICY.livePayoutsEnabled).toBe(false);
    expect(WITHDRAWAL_POLICY.feesEnabled).toBe(false);
    expect(WITHDRAWAL_POLICY.feeAtomic).toBe('0');
    expect(WITHDRAWAL_POLICY.assetSymbol).toBe('USD_TEST');
  });
});

describe('Withdrawal status transitions', () => {
  it('allows only defined state transitions', () => {
    expect(isAllowedWithdrawalTransition('requested', 'processing')).toBe(true);
    expect(isAllowedWithdrawalTransition('requested', 'cancelled')).toBe(true);
    expect(isAllowedWithdrawalTransition('processing', 'paid')).toBe(true);
    expect(isAllowedWithdrawalTransition('processing', 'review_required')).toBe(true);
    expect(isAllowedWithdrawalTransition('review_required', 'processing')).toBe(true);
  });

  it('prevents transitions out of terminal states', () => {
    for (const status of ['paid', 'failed', 'cancelled'] as const) {
      expect(isTerminalWithdrawalStatus(status)).toBe(true);
      expect(isAllowedWithdrawalTransition(status, 'processing')).toBe(false);
      expect(isAllowedWithdrawalTransition(status, 'paid')).toBe(false);
    }
  });

  it('allows investor cancellation only before provider processing', () => {
    expect(canInvestorCancelWithdrawal('requested')).toBe(true);
    expect(canInvestorCancelWithdrawal('processing')).toBe(false);
    expect(canInvestorCancelWithdrawal('review_required')).toBe(false);
    expect(canInvestorCancelWithdrawal('paid')).toBe(false);
  });
});

describe('Withdrawal idempotency and environment gate', () => {
  it('requires a 32-character lowercase hexadecimal request key', () => {
    expect(() => validateWithdrawalRequestKey('a'.repeat(32))).not.toThrow();
    expect(() => validateWithdrawalRequestKey('A'.repeat(32))).toThrow();
    expect(() => validateWithdrawalRequestKey('short')).toThrow();
    expect(() => validateWithdrawalRequestKey('a'.repeat(33))).toThrow();
  });

  it('fails closed unless the mock sandbox is explicitly configured', () => {
    vi.stubEnv('WITHDRAWAL_PROVIDER', 'mock');
    vi.stubEnv('WITHDRAWAL_ENVIRONMENT', 'sandbox');
    vi.stubEnv('WITHDRAWAL_DEV_ENABLED', 'true');
    vi.stubEnv('WITHDRAWAL_LIVE_ENABLED', 'false');

    expect(isMockWithdrawalEnabled()).toBe(true);

    vi.stubEnv('WITHDRAWAL_LIVE_ENABLED', 'true');
    expect(isMockWithdrawalEnabled()).toBe(false);

    vi.stubEnv('WITHDRAWAL_LIVE_ENABLED', 'false');
    vi.stubEnv('WITHDRAWAL_PROVIDER', 'squad');
    expect(isMockWithdrawalEnabled()).toBe(false);
  });
});
