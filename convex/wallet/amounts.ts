export const ZERO_ATOMIC = '0';

export const MAX_ASSET_DECIMALS = 36;

// Maximum unsigned 256-bit integer.
export const MAX_ATOMIC = BigInt(
  '115792089237316195423570985008687907853269984665640564039457584007913129639935',
);

const MAX_ATOMIC_DIGITS = 78;

function assertDecimals(decimals: number) {
  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > MAX_ASSET_DECIMALS
  ) {
    throw new RangeError('Unsupported asset precision.');
  }
}

// Convert BigInt into a validated database value.

export function toAtomicString(value: bigint): string {
  if (value < BigInt(0) || value > MAX_ATOMIC) {
    throw new RangeError('Atomic amount out of range.');
  }

  return value.toString(10);
}

// Validate a canonical atomic-unit string.

export function parseAtomic(value: string): bigint {
  if (
    value.length > MAX_ATOMIC_DIGITS ||
    value !== value.trim() ||
    !/^(0|[1-9][0-9]*)$/.test(value)
  ) {
    throw new Error('Invalid atomic amount.');
  }

  const amount = BigInt(value);

  toAtomicString(amount);

  return amount;
}

// Convert a human-readable amount into atomic units.

export function parseDisplayAmount(input: string, decimals: number): string {
  assertDecimals(decimals);

  if (
    input.length > MAX_ATOMIC_DIGITS + MAX_ASSET_DECIMALS + 1 ||
    input !== input.trim() ||
    !/^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(input)
  ) {
    throw new Error('Invalid decimal amount.');
  }

  const [whole, fraction = ''] = input.split('.');

  if (fraction.length > decimals) {
    throw new RangeError('Amount exceeds asset precision.');
  }

  return toAtomicString(BigInt(whole + fraction.padEnd(decimals, '0')));
}

// Format atomic units without floating-point conversion.

export function formatAtomicAmount(value: string, decimals: number): string {
  assertDecimals(decimals);

  const digits = parseAtomic(value).toString(10);

  if (decimals === 0) {
    return digits;
  }

  const padded = digits.padStart(decimals + 1, '0');

  return `${padded.slice(0, -decimals)}.` + padded.slice(-decimals);
}

// Exact addition.

export function addAtomic(a: string, b: string): string {
  return toAtomicString(parseAtomic(a) + parseAtomic(b));
}

// Exact subtraction with negative-balance protection.

export function subtractAtomic(a: string, b: string): string {
  return toAtomicString(parseAtomic(a) - parseAtomic(b));
}
