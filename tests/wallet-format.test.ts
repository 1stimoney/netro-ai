import { describe, expect, it } from 'vitest';

import { formatWalletAmount } from '../lib/wallet/format';

import { MAX_ATOMIC } from '../convex/wallet/amounts';

describe('Wallet balance formatting', () => {
  it('displays zero with two decimal places', () => {
    expect(formatWalletAmount('0', 6)).toBe('0.00');
  });

  it('formats ordinary asset balances', () => {
    expect(formatWalletAmount('125750000', 6)).toBe('125.75');
  });

  it('adds thousands separators', () => {
    expect(formatWalletAmount('1234567890123', 6)).toBe('1,234,567.890123');
  });

  it('preserves small atomic amounts', () => {
    expect(formatWalletAmount('1', 6)).toBe('0.000001');

    expect(formatWalletAmount('1', 18)).toBe('0.000000000000000001');
  });

  it('supports zero-decimal assets', () => {
    expect(formatWalletAmount('1234567', 0)).toBe('1,234,567');
  });

  it('supports one-decimal assets', () => {
    expect(formatWalletAmount('10', 1)).toBe('1.0');
  });

  it('preserves integers beyond safe Number precision', () => {
    expect(formatWalletAmount('9007199254740993', 0)).toBe(
      '9,007,199,254,740,993',
    );
  });

  it('supports aggregate wallet balances', () => {
    const total = (MAX_ATOMIC * BigInt(3)).toString();

    expect(formatWalletAmount(total, 0).replace(/,/g, '')).toBe(total);
  });

  it('rejects aggregate overflow', () => {
    const invalid = (MAX_ATOMIC * BigInt(3) + BigInt(1)).toString();

    expect(() => formatWalletAmount(invalid, 6)).toThrow();
  });

  it.each(['', '01', '-1', '1e6', '1.0', ' 100', '100\n'])(
    'rejects invalid amounts: %j',
    (value) => {
      expect(() => formatWalletAmount(value, 6)).toThrow();
    },
  );

  it.each([-1, 1.5, 37, NaN])(
    'rejects invalid asset precision: %s',
    (decimals) => {
      expect(() => formatWalletAmount('100', decimals)).toThrow();
    },
  );

  it('preserves every supported decimal scale', () => {
    const values = [
      '0',
      '1',
      '1234567890123',
      MAX_ATOMIC.toString(),
      (MAX_ATOMIC * BigInt(3)).toString(),
    ];

    for (let decimals = 0; decimals <= 36; decimals++) {
      for (const value of values) {
        const formatted = formatWalletAmount(value, decimals).replace(/,/g, '');

        const [whole, fraction = ''] = formatted.split('.');

        const recovered = BigInt(
          whole + fraction.padEnd(decimals, '0'),
        ).toString();

        expect(recovered).toBe(value);
      }
    }
  });
});
