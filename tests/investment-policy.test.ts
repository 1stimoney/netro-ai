import { describe, expect, it } from 'vitest';

import {
  INVESTMENT_POLICY,
  buildReturnPeriodKey,
  calculateReturnAmountAtomic,
  formatReturnRatePercent,
  getReturnDueAt,
  parseInvestmentAmount,
  parseReturnRatePercent,
  validateInvestmentTerms,
} from '../convex/investments/policy';

describe('investment amount and return policy', () => {
  it('parses USD_TEST principal into exact cents', () => {
    expect(parseInvestmentAmount('10')).toBe('1000');
    expect(parseInvestmentAmount('125.50')).toBe('12550');
    expect(parseInvestmentAmount('10000.00')).toBe('1000000');
  });

  it('rejects malformed, negative, over-precision and over-limit amounts', () => {
    for (const amount of ['', '-1', '1e3', '10.001', '010.00', '10000.01']) {
      expect(() => parseInvestmentAmount(amount)).toThrow();
    }
  });

  it('converts percentage strings to basis points without floating point', () => {
    expect(parseReturnRatePercent('1')).toBe(100);
    expect(parseReturnRatePercent('2.50')).toBe(250);
    expect(parseReturnRatePercent('0.01')).toBe(1);
    expect(formatReturnRatePercent(250)).toBe('2.50');
  });

  it('rejects invalid return percentages', () => {
    for (const rate of ['', '0', '0.00', '-1', '1.001', '100.01', '1e2']) {
      expect(() => parseReturnRatePercent(rate)).toThrow();
    }
  });

  it('calculates returns in cents using integer arithmetic', () => {
    expect(calculateReturnAmountAtomic('10000', 250)).toBe('250');
    expect(calculateReturnAmountAtomic('100000', 125)).toBe('1250');
    expect(() => calculateReturnAmountAtomic('100', 1)).toThrow(
      'Investment amount and return rate produce less than one cent per cycle.',
    );
  });

  it('requires a non-zero return before a product can be activated', () => {
    expect(() =>
      validateInvestmentTerms({
        minimumInvestmentAtomic: '1000',
        maximumInvestmentAtomic: '100000',
        returnRateBps: 0,
        returnPeriods: 12,
        status: 'active',
      }),
    ).toThrow('Set a return rate before publishing this investment.');

    expect(() =>
      validateInvestmentTerms({
        minimumInvestmentAtomic: '1000',
        maximumInvestmentAtomic: '100000',
        returnRateBps: 1,
        returnPeriods: 12,
        status: 'active',
      }),
    ).toThrow('Investment amount and return rate produce less than one cent per cycle.');

    expect(() =>
      validateInvestmentTerms({
        minimumInvestmentAtomic: '1000',
        maximumInvestmentAtomic: '100000',
        returnRateBps: 100,
        returnPeriods: 12,
        status: 'active',
      }),
    ).not.toThrow();
  });

  it('requires a finite positive return duration within the configured limit', () => {
    expect(() => validateInvestmentTerms({
      minimumInvestmentAtomic: '1000',
      maximumInvestmentAtomic: '100000',
      returnRateBps: 100,
      returnPeriods: 0,
      status: 'draft',
    })).toThrow('Return duration must be between 1 and 365 periods.');

    expect(() => validateInvestmentTerms({
      minimumInvestmentAtomic: '1000',
      maximumInvestmentAtomic: '100000',
      returnRateBps: 100,
      returnPeriods: 1.5,
      status: 'draft',
    })).toThrow();

    expect(() => validateInvestmentTerms({
      minimumInvestmentAtomic: '1000',
      maximumInvestmentAtomic: '100000',
      returnRateBps: 100,
      returnPeriods: 366,
      status: 'draft',
    })).toThrow();
  });

  it('keeps the sandbox maximum and rate guardrails explicit', () => {
    expect(INVESTMENT_POLICY.currency).toBe('USD_TEST');
    expect(INVESTMENT_POLICY.maximumInvestmentAtomic).toBe('1000000');
    expect(INVESTMENT_POLICY.maximumReturnRateBps).toBe(10000);
    expect(INVESTMENT_POLICY.defaultReturnPeriods).toBe(12);
    expect(INVESTMENT_POLICY.maximumReturnPeriods).toBe(365);
  });
});

describe('investment return schedule', () => {
  const day = 24 * 60 * 60 * 1000;

  it('schedules daily and weekly periods from the original start time', () => {
    const start = Date.UTC(2027, 0, 10, 12, 30);

    expect(getReturnDueAt(start, 'daily', 1)).toBe(start + day);
    expect(getReturnDueAt(start, 'daily', 3)).toBe(start + 3 * day);
    expect(getReturnDueAt(start, 'weekly', 2)).toBe(start + 14 * day);
    expect(getReturnDueAt(start, 'monthly', 12)).toBe(Date.UTC(2028, 0, 10, 12, 30));
  });

  it('clamps month-end dates without drifting later periods', () => {
    const start = Date.UTC(2027, 0, 31, 9, 15);

    expect(new Date(getReturnDueAt(start, 'monthly', 1)).toISOString()).toBe(
      '2027-02-28T09:15:00.000Z',
    );
    expect(new Date(getReturnDueAt(start, 'monthly', 2)).toISOString()).toBe(
      '2027-03-31T09:15:00.000Z',
    );
    expect(new Date(getReturnDueAt(start, 'monthly', 3)).toISOString()).toBe(
      '2027-04-30T09:15:00.000Z',
    );
  });

  it('handles leap-year February from a January month-end start', () => {
    const start = Date.UTC(2028, 0, 31, 0, 0);

    expect(new Date(getReturnDueAt(start, 'monthly', 1)).toISOString()).toBe(
      '2028-02-29T00:00:00.000Z',
    );
    expect(new Date(getReturnDueAt(start, 'monthly', 2)).toISOString()).toBe(
      '2028-03-31T00:00:00.000Z',
    );
  });

  it('rejects invalid period numbers and timestamps', () => {
    expect(() => getReturnDueAt(0, 'daily', 1)).toThrow();
    expect(() => getReturnDueAt(Date.now(), 'weekly', 0)).toThrow();
    expect(() => getReturnDueAt(Date.now(), 'monthly', 1.5)).toThrow();
  });

  it('builds deterministic period-specific idempotency keys', () => {
    expect(buildReturnPeriodKey('investment_123', 1800000000000)).toBe(
      'investment-return:investment_123:1800000000000',
    );
    expect(() => buildReturnPeriodKey('', 1800000000000)).toThrow();
  });
});
