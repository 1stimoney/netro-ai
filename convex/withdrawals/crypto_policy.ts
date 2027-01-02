import { parseAtomic, parseDisplayAmount } from '../wallet/amounts';

export type WithdrawalCryptoAsset = 'USDT' | 'BTC';
export type WithdrawalCryptoNetwork = 'TRC20' | 'BITCOIN';

export interface CryptoNetworkSpec {
  asset: WithdrawalCryptoAsset;
  network: WithdrawalCryptoNetwork;
  decimals: 6 | 8;
  rateDecimals: 8;
}

export function getCryptoNetworkSpec(
  asset: WithdrawalCryptoAsset,
  network: WithdrawalCryptoNetwork,
): CryptoNetworkSpec {
  if (asset === 'USDT' && network === 'TRC20') {
    return { asset, network, decimals: 6, rateDecimals: 8 };
  }

  if (asset === 'BTC' && network === 'BITCOIN') {
    return { asset, network, decimals: 8, rateDecimals: 8 };
  }

  throw new Error('The selected cryptocurrency and network are not supported.');
}

function toArrayBuffer(value: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(value.byteLength);
  new Uint8Array(buffer).set(value);
  return buffer;
}

function decodeBase58(value: string): Uint8Array | null {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let decoded = BigInt(0);

  for (const character of value) {
    const digit = alphabet.indexOf(character);

    if (digit < 0) return null;

    decoded = decoded * BigInt(58) + BigInt(digit);
  }

  const leadingZeroes = value.match(/^1*/u)?.[0].length ?? 0;

  if (decoded === BigInt(0)) {
    return new Uint8Array(leadingZeroes);
  }

  let hex = decoded.toString(16);

  if (hex.length % 2 !== 0) hex = `0${hex}`;

  const bytes = new Uint8Array(hex.length / 2);

  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }

  const result = new Uint8Array(leadingZeroes + bytes.length);
  result.set(bytes, leadingZeroes);

  return result;
}

async function sha256(value: Uint8Array): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(value));
  return new Uint8Array(digest);
}

async function isValidBase58Check(
  value: string,
  allowedVersions: readonly number[],
): Promise<boolean> {
  const decoded = decodeBase58(value);

  if (!decoded || decoded.length !== 25) return false;

  const payload = decoded.slice(0, 21);
  const checksum = decoded.slice(21);
  const firstHash = await sha256(payload);
  const secondHash = await sha256(firstHash);

  if (!checksum.every((byte, index) => byte === secondHash[index])) {
    return false;
  }

  return allowedVersions.includes(payload[0]);
}

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_GENERATORS = [
  0x3b6a57b2,
  0x26508e6d,
  0x1ea119fa,
  0x3d4233dd,
  0x2a1462b3,
] as const;

function bech32Polymod(values: readonly number[]): number {
  let checksum = 1;

  for (const value of values) {
    const top = checksum >>> 25;
    checksum = ((checksum & 0x1ffffff) << 5) ^ value;

    for (let index = 0; index < BECH32_GENERATORS.length; index += 1) {
      if (((top >>> index) & 1) !== 0) {
        checksum ^= BECH32_GENERATORS[index];
      }
    }
  }

  return checksum >>> 0;
}

function expandHrp(hrp: string): number[] {
  const high = Array.from(hrp, (character) => character.charCodeAt(0) >>> 5);
  const low = Array.from(hrp, (character) => character.charCodeAt(0) & 31);

  return [...high, 0, ...low];
}

function convertBits(
  values: readonly number[],
  fromBits: number,
  toBits: number,
  pad: boolean,
): number[] | null {
  let accumulator = 0;
  let bits = 0;
  const result: number[] = [];
  const maxValue = (1 << toBits) - 1;
  const maxAccumulator = (1 << (fromBits + toBits - 1)) - 1;

  for (const value of values) {
    if (value < 0 || (value >>> fromBits) !== 0) return null;

    accumulator =
      ((accumulator << fromBits) | value) & maxAccumulator;
    bits += fromBits;

    while (bits >= toBits) {
      bits -= toBits;
      result.push((accumulator >>> bits) & maxValue);
    }
  }

  if (pad) {
    if (bits > 0) {
      result.push((accumulator << (toBits - bits)) & maxValue);
    }
  } else if (
    bits >= fromBits ||
    ((accumulator << (toBits - bits)) & maxValue) !== 0
  ) {
    return null;
  }

  return result;
}

function isValidBitcoinSegwitAddress(value: string): boolean {
  if (value.length < 14 || value.length > 90) return false;

  const hasLower = value !== value.toUpperCase();
  const hasUpper = value !== value.toLowerCase();

  if (hasLower && hasUpper) return false;

  const address = value.toLowerCase();
  const separator = address.lastIndexOf('1');

  if (separator < 1 || separator + 7 > address.length) return false;

  const hrp = address.slice(0, separator);

  if (hrp !== 'bc') return false;

  const data: number[] = [];

  for (const character of address.slice(separator + 1)) {
    const valueIndex = BECH32_CHARSET.indexOf(character);

    if (valueIndex < 0) return false;

    data.push(valueIndex);
  }

  if (data.length < 7) return false;

  const polymod = bech32Polymod([...expandHrp(hrp), ...data]);
  const encoding =
    polymod === 1
      ? 'bech32'
      : polymod === 0x2bc830a3
        ? 'bech32m'
        : null;

  if (!encoding) return false;

  const witnessVersion = data[0];

  if (witnessVersion < 0 || witnessVersion > 16) return false;

  const program = convertBits(data.slice(1, -6), 5, 8, false);

  if (!program || program.length < 2 || program.length > 40) return false;

  if (witnessVersion === 0) {
    return (
      encoding === 'bech32' &&
      (program.length === 20 || program.length === 32)
    );
  }

  if (encoding !== 'bech32m') return false;

  return witnessVersion !== 1 || program.length === 32;
}

/**
 * Performs network-specific address checksum and format validation.
 * It does not prove that an address is controlled by the investor.
 */
export async function normalizeCryptoDestinationAddress(
  asset: WithdrawalCryptoAsset,
  network: WithdrawalCryptoNetwork,
  input: string,
): Promise<string> {
  getCryptoNetworkSpec(asset, network);

  const address = input.trim();

  if (
    address.length === 0 ||
    address.length > 128 ||
    !/^[\x21-\x7e]+$/u.test(address)
  ) {
    throw new Error('Enter a valid destination wallet address.');
  }

  if (asset === 'USDT' && network === 'TRC20') {
    if (
      address.length !== 34 ||
      !address.startsWith('T') ||
      !(await isValidBase58Check(address, [0x41]))
    ) {
      throw new Error('Enter a valid TRON mainnet address for USDT TRC20.');
    }

    return address;
  }

  if (asset === 'BTC' && network === 'BITCOIN') {
    const valid = address.toLowerCase().startsWith('bc1')
      ? isValidBitcoinSegwitAddress(address)
      : address.length >= 26 &&
        address.length <= 35 &&
        (await isValidBase58Check(address, [0x00, 0x05]));

    if (!valid) {
      throw new Error('Enter a valid Bitcoin mainnet wallet address.');
    }

    return address.startsWith('bc1') || address.startsWith('BC1')
      ? address.toLowerCase()
      : address;
  }

  throw new Error('The selected cryptocurrency and network are not supported.');
}

export function normalizeCryptoTransactionHash(input: string): string {
  const hash = input.trim().toLowerCase();

  if (!/^[a-f0-9]{64}$/u.test(hash)) {
    throw new Error('Enter a valid 64-character blockchain transaction hash.');
  }

  return hash;
}

export function parseCryptoAmountAtomic(
  asset: WithdrawalCryptoAsset,
  network: WithdrawalCryptoNetwork,
  amount: string,
): string {
  const { decimals } = getCryptoNetworkSpec(asset, network);
  const atomic = parseDisplayAmount(amount, decimals);

  if (parseAtomic(atomic) <= BigInt(0)) {
    throw new Error('The recorded crypto payout amount must be greater than zero.');
  }

  return atomic;
}

export function parseExchangeRateUsdAtomic(rate: string): string {
  const atomic = parseDisplayAmount(rate, 8);

  if (parseAtomic(atomic) <= BigInt(0)) {
    throw new Error('The recorded USD exchange rate must be greater than zero.');
  }

  return atomic;
}

/**
 * Reconcile the recorded crypto amount and USD-per-coin rate against the
 * reserved USD request. Rounding tolerance is one cent.
 */
export function validatePayoutConversion(
  usdAmountAtomic: string,
  cryptoAmountAtomic: string,
  cryptoDecimals: number,
  exchangeRateUsdAtomic: string,
): void {
  if (!Number.isInteger(cryptoDecimals) || cryptoDecimals < 0 || cryptoDecimals > 18) {
    throw new Error('The crypto payout precision is invalid.');
  }

  const requestedCents = parseAtomic(usdAmountAtomic);
  const cryptoAmount = parseAtomic(cryptoAmountAtomic);
  const exchangeRate = parseAtomic(exchangeRateUsdAtomic);

  const scale = 1BigInt(0) ** BigInt(cryptoDecimals + 8);
  const calculatedCents =
    (cryptoAmount * exchangeRate * 10BigInt(0) + scale / BigInt(2)) / scale;

  const difference =
    calculatedCents >= requestedCents
      ? calculatedCents - requestedCents
      : requestedCents - calculatedCents;

  if (difference > BigInt(1)) {
    throw new Error(
      'The recorded crypto amount and exchange rate do not reconcile to the requested USD amount.',
    );
  }
}
