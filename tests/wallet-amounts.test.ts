import { describe, expect, it } from 'vitest';

import {
  ZERO_ATOMIC,
  MAX_ATOMIC,
  parseAtomic,
  toAtomicString,
  parseDisplayAmount,
  formatAtomicAmount,
  addAtomic,
  subtractAtomic,
} from '../convex/wallet/amounts';

describe('Atomic amount validation', () => {
  it('accepts zero', () => {
    expect(parseAtomic(ZERO_ATOMIC)).toBe(BigInt(0));
  });

  it('accepts the maximum atomic value', () => {
    expect(parseAtomic(MAX_ATOMIC.toString())).toBe(MAX_ATOMIC);
  });

  it.each([
    '',
    '01',
    '-1',
    '+1',
    '1.5',
    '1e6',
    ' 100',
    '100 ',
    '100\n',
    'NaN',
    'Infinity',
    '9'.repeat(79),
  ])('rejects invalid atomic input: %j', (value) => {
    expect(() => parseAtomic(value)).toThrow();
  });

  it('rejects values above the maximum', () => {
    expect(() => toAtomicString(MAX_ATOMIC + BigInt(1))).toThrow();
  });
});

describe('Display amount conversion', () => {
  it('converts six-decimal asset amounts', () => {
    expect(parseDisplayAmount('125.75', 6)).toBe('125750000');
  });

  it('supports eighteen-decimal precision', () => {
    expect(parseDisplayAmount('0.000000000000000001', 18)).toBe('1');
  });

  it('supports assets without decimal places', () => {
    expect(parseDisplayAmount('125', 0)).toBe('125');
  });

  it('rejects excess fractional precision', () => {
    expect(() => parseDisplayAmount('1.0000001', 6)).toThrow();
  });

  it.each([-1, 1.5, 37, NaN])(
    'rejects unsupported decimal scales: %s',
    (decimals) => {
      expect(() => parseDisplayAmount('1', decimals)).toThrow();
    },
  );

  it('formats the complete decimal representation', () => {
    expect(formatAtomicAmount('125750000', 6)).toBe('125.750000');
  });

  it('preserves very small amounts', () => {
    expect(formatAtomicAmount('1', 18)).toBe('0.000000000000000001');
  });

  it('round-trips every supported decimal scale', () => {
    const values = ['0', '1', '125750000', MAX_ATOMIC.toString()];

    for (let decimals = 0; decimals <= 36; decimals++) {
      for (const value of values) {
        const formatted = formatAtomicAmount(value, decimals);

        expect(parseDisplayAmount(formatted, decimals)).toBe(value);
      }
    }
  });
});

describe('Exact financial arithmetic', () => {
  it('adds decimal amounts without rounding errors', () => {
    const a = parseDisplayAmount('0.1', 6);
    const b = parseDisplayAmount('0.2', 6);

    expect(formatAtomicAmount(addAtomic(a, b), 6)).toBe('0.300000');
  });

  it('preserves values above Number.MAX_SAFE_INTEGER', () => {
    expect(addAtomic('9007199254740993', '1')).toBe('9007199254740994');
  });

  it('subtracts amounts exactly', () => {
    expect(subtractAtomic('1000000', '250000')).toBe('750000');
  });

  it('allows a balance to reach zero', () => {
    expect(subtractAtomic('100', '100')).toBe('0');
  });

  it('prevents negative balances', () => {
    expect(() => subtractAtomic('100', '101')).toThrow();
  });

  it('prevents arithmetic overflow', () => {
    expect(() => addAtomic(MAX_ATOMIC.toString(), '1')).toThrow();
  });
});
