import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  decryptBeneficiaryAccount,
  encryptBeneficiaryAccount,
  fingerprintBeneficiaryAccount,
} from '../convex/withdrawals/beneficiary_crypto';

const context = {
  userId: 'user_test_001',
  countryCode: 'NG',
  bankCode: 'TEST-001',
};

afterEach(() => {
  vi.unstubAllEnvs();
});

function configureKeys() {
  vi.stubEnv('WITHDRAWAL_BENEFICIARY_ENCRYPTION_KEY_VERSION', '1');
  vi.stubEnv(
    'WITHDRAWAL_BENEFICIARY_ENCRYPTION_KEY_V1',
    '11'.repeat(32),
  );
  vi.stubEnv('WITHDRAWAL_BENEFICIARY_LOOKUP_SECRET', '22'.repeat(32));
}

describe('beneficiary account encryption', () => {
  it('encrypts and decrypts an account number using AES-GCM', async () => {
    configureKeys();

    const encrypted = await encryptBeneficiaryAccount({
      ...context,
      accountNumber: '0123456789',
    });

    expect(encrypted.ciphertext).not.toContain('0123456789');
    expect(encrypted.iv).toHaveLength(24);
    expect(encrypted.keyVersion).toBe(1);

    await expect(
      decryptBeneficiaryAccount({
        ...context,
        ...encrypted,
      }),
    ).resolves.toBe('0123456789');
  });

  it('binds ciphertext to investor, country, and bank code', async () => {
    configureKeys();

    const encrypted = await encryptBeneficiaryAccount({
      ...context,
      accountNumber: '0123456789',
    });

    await expect(
      decryptBeneficiaryAccount({
        ...context,
        ...encrypted,
        bankCode: 'OTHER-BANK',
      }),
    ).rejects.toThrow();
  });

  it('uses a keyed deterministic fingerprint for duplicate detection', async () => {
    configureKeys();

    const input = {
      ...context,
      accountNumber: '0123456789',
    };

    const first = await fingerprintBeneficiaryAccount(input);
    const second = await fingerprintBeneficiaryAccount(input);
    const otherBank = await fingerprintBeneficiaryAccount({
      ...input,
      bankCode: 'OTHER-BANK',
    });

    expect(first).toBe(second);
    expect(first).not.toBe(otherBank);
    expect(first).toHaveLength(64);
    expect(first).not.toContain(input.accountNumber);
  });

  it('fails closed when encryption or lookup secrets are missing', async () => {
    await expect(
      encryptBeneficiaryAccount({
        ...context,
        accountNumber: '0123456789',
      }),
    ).rejects.toThrow();

    vi.stubEnv('WITHDRAWAL_BENEFICIARY_ENCRYPTION_KEY_VERSION', '1');
    vi.stubEnv(
      'WITHDRAWAL_BENEFICIARY_ENCRYPTION_KEY_V1',
      '11'.repeat(32),
    );

    await expect(
      fingerprintBeneficiaryAccount({
        ...context,
        accountNumber: '0123456789',
      }),
    ).rejects.toThrow();
  });
});
