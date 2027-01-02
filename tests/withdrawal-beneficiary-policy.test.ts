import { describe, expect, it } from 'vitest';

import {
  accountHolderMatchesIdentity,
  isBeneficiaryUsable,
  normalizeAccountHolderName,
  normalizeAccountNumber,
  normalizeBankCode,
  normalizeBankName,
  normalizeCountryCode,
  validateBeneficiaryRequestKey,
} from '../convex/withdrawals/beneficiary_policy';

describe('beneficiary account details', () => {
  it('normalizes account numbers without changing their value', () => {
    expect(normalizeAccountNumber(' 1234 5678 90 ')).toBe('1234567890');
    expect(normalizeAccountNumber('ab-1234-XY')).toBe('AB1234XY');
  });

  it('rejects malformed account numbers', () => {
    expect(() => normalizeAccountNumber('123')).toThrow();
    expect(() => normalizeAccountNumber('A'.repeat(35))).toThrow();
    expect(() => normalizeAccountNumber('1234/5678')).toThrow();
    expect(() => normalizeAccountNumber('12.34')).toThrow();
  });

  it('normalizes bank and country identifiers', () => {
    expect(normalizeBankName('  Example   Bank ')).toBe('Example Bank');
    expect(normalizeBankCode(' ab-001 ')).toBe('AB-001');
    expect(normalizeCountryCode(' ng ')).toBe('NG');
  });

  it('rejects invalid bank and country identifiers', () => {
    expect(() => normalizeBankName('')).toThrow();
    expect(() => normalizeBankCode('bad code')).toThrow();
    expect(() => normalizeCountryCode('NGA')).toThrow();
    expect(() => normalizeCountryCode('1G')).toThrow();
  });

  it('normalizes account-holder names and rejects unsafe input', () => {
    expect(normalizeAccountHolderName(' Ada   Lovelace ')).toBe('Ada Lovelace');
    expect(() => normalizeAccountHolderName('123456')).toThrow();
    expect(() => normalizeAccountHolderName('')).toThrow();
  });

  it('requires the beneficiary name to match the approved investor identity', () => {
    expect(
      accountHolderMatchesIdentity('ADA LOVELACE', 'Ada', 'Lovelace'),
    ).toBe(true);

    expect(
      accountHolderMatchesIdentity('Grace Hopper', 'Ada', 'Lovelace'),
    ).toBe(false);
  });

  it('only verified beneficiaries are usable', () => {
    expect(isBeneficiaryUsable('verified')).toBe(true);
    expect(isBeneficiaryUsable('pending_verification')).toBe(false);
    expect(isBeneficiaryUsable('verification_failed')).toBe(false);
    expect(isBeneficiaryUsable('disabled')).toBe(false);
  });

  it('requires a lowercase hexadecimal idempotency key', () => {
    expect(() => validateBeneficiaryRequestKey('a'.repeat(32))).not.toThrow();
    expect(() => validateBeneficiaryRequestKey('A'.repeat(32))).toThrow();
    expect(() => validateBeneficiaryRequestKey('short')).toThrow();
  });
});
