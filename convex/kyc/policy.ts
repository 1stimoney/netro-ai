import { isValidDateOfBirth } from '../profile/validation';

export const KYC_POLICY = {
  version: 1,
  minimumAge: 18,
} as const;

function normalizeCountry(value: string) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function getKycConfiguration() {
  const countries = new Set(
    (process.env.KYC_DEV_ALLOWED_COUNTRIES ?? '')
      .split(',')
      .map(normalizeCountry)
      .filter(Boolean),
  );

  return {
    enabled: process.env.KYC_DEV_ENABLED === 'true' && countries.size > 0,

    countries,
  };
}

export function isCountryAllowed(
  country: string,
  countries: ReadonlySet<string>,
) {
  return countries.has(normalizeCountry(country));
}

export function calculateAge(dateOfBirth: string, now: number): number | null {
  if (!isValidDateOfBirth(dateOfBirth, now)) {
    return null;
  }

  const [year, month, day] = dateOfBirth.split('-').map(Number);

  const today = new Date(now);

  let age = today.getUTCFullYear() - year;

  const currentMonth = today.getUTCMonth() + 1;
  const currentDay = today.getUTCDate();

  const birthdayNotReached =
    currentMonth < month || (currentMonth === month && currentDay < day);

  if (birthdayNotReached) {
    age -= 1;
  }

  return age;
}
