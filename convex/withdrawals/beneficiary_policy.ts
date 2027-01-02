export const BENEFICIARY_POLICY = {
  version: 1,
  currency: 'USD',
  maximumActiveBeneficiaries: 10,
  maximumVerificationAttempts: 3,
  verificationCooldownMs: 30_000,
  accountNumberMinimumLength: 4,
  accountNumberMaximumLength: 34,
  bankNameMaximumLength: 100,
  bankCodeMaximumLength: 20,
  accountHolderNameMaximumLength: 120,
  verificationMode: 'simulated',
} as const;

export type BeneficiaryStatus =
  | 'pending_verification'
  | 'verified'
  | 'verification_failed'
  | 'disabled';

export function normalizeBeneficiaryName(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase('en-US');
}

export function normalizeAccountHolderName(value: string): string {
  const normalized = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');

  if (
    normalized.length === 0 ||
    normalized.length > BENEFICIARY_POLICY.accountHolderNameMaximumLength ||
    !/^[\p{L}\p{M} .’'-]+$/u.test(normalized) ||
    !/\p{L}/u.test(normalized)
  ) {
    throw new Error('Enter a valid bank account-holder name.');
  }

  return normalized;
}

export function accountHolderMatchesIdentity(
  accountHolderName: string,
  firstName: string,
  lastName: string,
): boolean {
  return (
    normalizeBeneficiaryName(accountHolderName) ===
    normalizeBeneficiaryName(`${firstName} ${lastName}`)
  );
}

export function normalizeAccountNumber(value: string): string {
  const normalized = value.normalize('NFKC').replace(/[\s-]/gu, '').toUpperCase();

  if (
    normalized.length < BENEFICIARY_POLICY.accountNumberMinimumLength ||
    normalized.length > BENEFICIARY_POLICY.accountNumberMaximumLength ||
    !/^[A-Z0-9]+$/.test(normalized)
  ) {
    throw new Error('Enter a valid bank account number.');
  }

  return normalized;
}

export function normalizeBankName(value: string): string {
  const normalized = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');

  if (
    normalized.length < 2 ||
    normalized.length > BENEFICIARY_POLICY.bankNameMaximumLength ||
    /[\u0000-\u001f\u007f]/u.test(normalized)
  ) {
    throw new Error('Enter a valid bank name.');
  }

  return normalized;
}

export function normalizeBankCode(value: string): string {
  const normalized = value.normalize('NFKC').trim().toUpperCase();

  if (
    normalized.length < 1 ||
    normalized.length > BENEFICIARY_POLICY.bankCodeMaximumLength ||
    !/^[A-Z0-9][A-Z0-9._/-]*$/.test(normalized)
  ) {
    throw new Error('Enter a valid bank code.');
  }

  return normalized;
}

export function normalizeCountryCode(value: string): string {
  const normalized = value.normalize('NFKC').trim().toUpperCase();

  if (!/^[A-Z]{2}$/.test(normalized)) {
    throw new Error('Enter a valid two-letter country code.');
  }

  return normalized;
}

export function validateBeneficiaryRequestKey(value: string): void {
  if (!/^[a-f0-9]{32}$/.test(value)) {
    throw new Error('Invalid beneficiary request key.');
  }
}

export function isBeneficiaryUsable(status: BeneficiaryStatus): boolean {
  return status === 'verified';
}
