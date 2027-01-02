import { describe, expect, it } from 'vitest';

import {
  getCryptoNetworkSpec,
  normalizeCryptoDestinationAddress,
  normalizeCryptoTransactionHash,
  parseCryptoAmountAtomic,
  parseExchangeRateUsdAtomic,
  validatePayoutConversion,
} from '../convex/withdrawals/crypto_policy';

describe('supported crypto withdrawal networks', () => {
  it('supports only USDT TRC20 and BTC Bitcoin mainnet', () => {
    expect(getCryptoNetworkSpec('USDT', 'TRC20').decimals).toBe(6);
    expect(getCryptoNetworkSpec('BTC', 'BITCOIN').decimals).toBe(8);

    expect(() =>
      getCryptoNetworkSpec('USDT', 'BITCOIN' as never),
    ).toThrow('The selected cryptocurrency and network are not supported.');
  });

  it('validates a TRON Base58Check address for USDT TRC20', async () => {
    const address = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';

    await expect(
      normalizeCryptoDestinationAddress('USDT', 'TRC20', address),
    ).resolves.toBe(address);

    await expect(
      normalizeCryptoDestinationAddress(
        'USDT',
        'TRC20',
        'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwa',
      ),
    ).rejects.toThrow('Enter a valid TRON mainnet address');
  });

  it('validates Bitcoin Base58Check and SegWit addresses', async () => {
    const legacy = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';
    const segwit = 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh';

    await expect(
      normalizeCryptoDestinationAddress('BTC', 'BITCOIN', legacy),
    ).resolves.toBe(legacy);

    await expect(
      normalizeCryptoDestinationAddress('BTC', 'BITCOIN', segwit),
    ).resolves.toBe(segwit);
  });

  it('rejects addresses from the wrong network and invalid checksums', async () => {
    await expect(
      normalizeCryptoDestinationAddress(
        'USDT',
        'TRC20',
        '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
      ),
    ).rejects.toThrow('Enter a valid TRON mainnet address');

    await expect(
      normalizeCryptoDestinationAddress(
        'BTC',
        'BITCOIN',
        'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlhx',
      ),
    ).rejects.toThrow('Enter a valid Bitcoin mainnet wallet address');
  });

  it('parses crypto amounts and USD exchange rates without floating point rounding', () => {
    expect(parseCryptoAmountAtomic('USDT', 'TRC20', '12.345678')).toBe(
      '12345678',
    );
    expect(parseCryptoAmountAtomic('BTC', 'BITCOIN', '0.00000001')).toBe('1');
    expect(parseExchangeRateUsdAtomic('25000.12500000')).toBe(
      '2500012500000',
    );

    expect(() =>
      parseCryptoAmountAtomic('BTC', 'BITCOIN', '0.000000001'),
    ).toThrow();
    expect(() => parseCryptoAmountAtomic('USDT', 'TRC20', '0')).toThrow();
    expect(() => parseExchangeRateUsdAtomic('0')).toThrow();
  });

  it('reconciles the recorded crypto payout and exchange rate to the USD request', () => {
    expect(() =>
      validatePayoutConversion(
        '10000',
        '100000000',
        6,
        '100000000',
      ),
    ).not.toThrow();

    expect(() =>
      validatePayoutConversion(
        '10000',
        '100000',
        8,
        '10000000000000',
      ),
    ).not.toThrow();

    expect(() =>
      validatePayoutConversion(
        '10000',
        '90000000',
        6,
        '100000000',
      ),
    ).toThrow('do not reconcile');
  });

  it('requires a 32-byte transaction hash', () => {
    expect(normalizeCryptoTransactionHash('A'.repeat(64))).toBe(
      'a'.repeat(64),
    );
    expect(() => normalizeCryptoTransactionHash('abc123')).toThrow();
    expect(() => normalizeCryptoTransactionHash('g'.repeat(64))).toThrow();
  });
});
