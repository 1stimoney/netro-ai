import { MAX_ATOMIC, MAX_ASSET_DECIMALS } from '../../convex/wallet/amounts';

const MAX_WALLET_TOTAL = MAX_ATOMIC * BigInt(3);
const MAX_DIGITS = MAX_WALLET_TOTAL.toString().length;

export function formatWalletAmount(value: string, decimals: number): string {
  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > MAX_ASSET_DECIMALS
  ) {
    throw new RangeError('Invalid asset precision.');
  }

  if (
    value.length > MAX_DIGITS ||
    value !== value.trim() ||
    !/^(0|[1-9][0-9]*)$/.test(value)
  ) {
    throw new Error('Invalid wallet amount.');
  }

  if (BigInt(value) > MAX_WALLET_TOTAL) {
    throw new RangeError('Wallet amount exceeds the aggregate limit.');
  }

  const digits = value.padStart(decimals + 1, '0');

  const whole = decimals === 0 ? digits : digits.slice(0, -decimals);

  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  if (decimals === 0) return grouped;

  const fraction = digits
    .slice(-decimals)
    .replace(/0+$/, '')
    .padEnd(Math.min(2, decimals), '0');

  return fraction ? `${grouped}.${fraction}` : grouped;
}
