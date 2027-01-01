import { describe, expect, it } from 'vitest';

import {
  normalizeName,
  normalizeText,
  isValidDateOfBirth,
} from '../convex/profile/validation';

import { calculateProfileCompletion } from '../convex/profile/completion_policy';

import { calculateAge, isCountryAllowed } from '../convex/kyc/policy';

import { normalizeSha256 } from '../convex/kyc/checksum';

import type { Doc } from '../convex/_generated/dataModel';

const NOW = Date.UTC(2026, 11, 31);

const personalDetails: Doc<'personalDetails'>['details'] = {
  dateOfBirth: '1995-06-15',
  gender: null,
  country: 'Nigeria',
  addressLine1: '10 Synthetic Test Street',
  addressLine2: '',
  city: 'Test City',
  region: '',
  postalCode: '',
};

describe('Personal information validation', () => {
  it('normalizes whitespace in names', () => {
    expect(normalizeName('  John   Paul  ')).toBe('John Paul');
  });

  it('accepts Unicode names and supported punctuation', () => {
    expect(normalizeName('Chinedu')).toBe('Chinedu');
    expect(normalizeName('Éléonore')).toBe('Éléonore');
    expect(normalizeName('O’Connor')).toBe('O’Connor');
  });

  it('rejects empty and invalid names', () => {
    expect(normalizeName('')).toBeNull();
    expect(normalizeName('John123')).toBeNull();
    expect(normalizeName('John\nDoe')).toBeNull();
  });

  it('rejects missing required text', () => {
    expect(normalizeText('   ', 100)).toBeNull();
  });

  it('allows empty optional text', () => {
    expect(normalizeText('', 100, false)).toBe('');
  });
});

describe('Date of birth and age policy', () => {
  it('accepts a valid past date', () => {
    expect(isValidDateOfBirth('1995-06-15', NOW)).toBe(true);
  });

  it('rejects impossible dates', () => {
    expect(isValidDateOfBirth('2025-02-29', NOW)).toBe(false);

    expect(isValidDateOfBirth('2026-04-31', NOW)).toBe(false);
  });

  it('rejects future dates', () => {
    expect(isValidDateOfBirth('2027-01-01', NOW)).toBe(false);
  });

  it('accepts valid leap-day dates', () => {
    expect(isValidDateOfBirth('2000-02-29', NOW)).toBe(true);
  });

  it('calculates the exact eighteenth birthday', () => {
    expect(calculateAge('2008-12-31', NOW)).toBe(18);

    expect(calculateAge('2009-01-01', NOW)).toBe(17);
  });

  it('handles leap-day birthdays under the current policy', () => {
    expect(calculateAge('2008-02-29', Date.UTC(2026, 1, 28))).toBe(17);

    expect(calculateAge('2008-02-29', Date.UTC(2026, 2, 1))).toBe(18);
  });

  it('matches only configured countries', () => {
    const countries = new Set(['nigeria']);

    expect(isCountryAllowed(' NIGERIA ', countries)).toBe(true);

    expect(isCountryAllowed('Ghana', countries)).toBe(false);
  });
});

describe('Profile completion engine', () => {
  it('returns 20% for an email-only account', () => {
    const result = calculateProfileCompletion(
      { emailVerifiedAt: NOW - 1000 },
      null,
      NOW,
    );

    expect(result.percentage).toBe(20);
    expect(result.completed).toBe(false);
  });

  it('returns 40% when names are also provided', () => {
    const result = calculateProfileCompletion(
      {
        firstName: 'John',
        lastName: 'Doe',
        emailVerifiedAt: NOW - 1000,
      },
      null,
      NOW,
    );

    expect(result.percentage).toBe(40);
  });

  it('returns 100% with complete required information', () => {
    const result = calculateProfileCompletion(
      {
        firstName: 'John',
        lastName: 'Doe',
        emailVerifiedAt: NOW - 1000,
      },
      personalDetails,
      NOW,
    );

    expect(result.percentage).toBe(100);
    expect(result.completed).toBe(true);
  });

  it('does not count a missing address as complete', () => {
    const result = calculateProfileCompletion(
      {
        firstName: 'John',
        lastName: 'Doe',
        emailVerifiedAt: NOW - 1000,
      },
      {
        ...personalDetails,
        addressLine1: '',
      },
      NOW,
    );

    expect(result.percentage).toBe(80);
    expect(result.completed).toBe(false);
  });
});

describe('SHA-256 checksum normalization', () => {
  const bytes = Uint8Array.from({ length: 32 }, (_, index) => index);

  const hex = Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

  const base64 = btoa(String.fromCharCode(...bytes));

  it('accepts hexadecimal digests', () => {
    expect(normalizeSha256(hex)).toBe(hex);

    expect(normalizeSha256(hex.toUpperCase())).toBe(hex);
  });

  it('accepts standard Base64 digests', () => {
    expect(normalizeSha256(base64)).toBe(hex);

    expect(normalizeSha256(base64.replace(/=$/, ''))).toBe(hex);
  });

  it('accepts Base64URL without losing case', () => {
    const specialBytes = new Uint8Array(32).fill(255);

    const encoded = btoa(String.fromCharCode(...specialBytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=$/, '');

    expect(normalizeSha256(encoded)).toBe('ff'.repeat(32));
  });

  it('rejects malformed digests', () => {
    expect(normalizeSha256('invalid')).toBeNull();
    expect(normalizeSha256('a'.repeat(63))).toBeNull();

    expect(normalizeSha256('A'.repeat(42) + 'B')).toBeNull();
  });

  it('does not treat different digests as equal', () => {
    expect(normalizeSha256(base64)).not.toBe(normalizeSha256('f'.repeat(64)));
  });
});
