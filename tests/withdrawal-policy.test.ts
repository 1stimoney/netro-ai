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
  parseMinimumWithdrawalAmount,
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
      'Withdrawal amount is below the configured minimum.',
    );
    expect(() => parseWithdrawalAmount('0.00')).toThrow();
  });

  it('uses an administrator-supplied minimum without changing the hard maximum', () => {
    expect(parseWithdrawalAmount('0.50', '50')).toBe('50');
    expect(() => parseWithdrawalAmount('0.49', '50')).toThrow(
      'Withdrawal amount is below the configured minimum.',
    );
    expect(() => parseWithdrawalAmount('10000.01', '50')).toThrow(
      'Withdrawal amount exceeds the sandbox maximum.',
    );
  });

  it('validates administrator-configured minimum limits', () => {
    expect(parseMinimumWithdrawalAmount('0.01')).toBe('1');
    expect(parseMinimumWithdrawalAmount('250.50')).toBe('25050');

    expect(() => parseMinimumWithdrawalAmount('0.00')).toThrow(
      'The minimum withdrawal limit must be at least $0.01.',
    );
    expect(() => parseMinimumWithdrawalAmount('10000.01')).toThrow(
      'The minimum withdrawal limit cannot exceed the $10,000.00 maximum.',
    );
    expect(() => parseMinimumWithdrawalAmount('1.001')).toThrow();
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
    expect(isAllowedWithdrawalTransition('pending', 'under_review')).toBe(true);
    expect(isAllowedWithdrawalTransition('pending', 'processing')).toBe(false);
    expect(isAllowedWithdrawalTransition('pending', 'cancelled')).toBe(true);
    expect(isAllowedWithdrawalTransition('under_review', 'approved')).toBe(true);
    expect(isAllowedWithdrawalTransition('approved', 'processing')).toBe(true);
    expect(isAllowedWithdrawalTransition('processing', 'completed')).toBe(true);
    expect(isAllowedWithdrawalTransition('processing', 'under_review')).toBe(true);
  });

  it('prevents transitions out of terminal states', () => {
    for (const status of [
      'completed',
      'rejected',
      'failed',
      'cancelled',
    ] as const) {
      expect(isTerminalWithdrawalStatus(status)).toBe(true);
      expect(isAllowedWithdrawalTransition(status, 'processing')).toBe(false);
      expect(isAllowedWithdrawalTransition(status, 'completed')).toBe(false);
    }
  });

  it('allows investor cancellation only before provider processing', () => {
    expect(canInvestorCancelWithdrawal('pending')).toBe(true);
    expect(canInvestorCancelWithdrawal('under_review')).toBe(false);
    expect(canInvestorCancelWithdrawal('approved')).toBe(false);
    expect(canInvestorCancelWithdrawal('processing')).toBe(false);
    expect(canInvestorCancelWithdrawal('completed')).toBe(false);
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
