/* ========================================
   NETRO AI — SHARED PROFILE VALIDATION
======================================== */

export function normalizeName(input: string): string | null {
  if (input.length > 256 || /\p{C}/u.test(input)) {
    return null;
  }

  const name = input.normalize('NFC').trim().replace(/\s+/gu, ' ');

  if (name.length === 0 || name.length > 80 || !/\p{L}/u.test(name)) {
    return null;
  }

  if (!/^[\p{L}\p{M} .'\u2019\u2010\u2011-]+$/u.test(name)) {
    return null;
  }

  return name;
}

export function normalizeText(
  input: string,
  maxLength: number,
  required = true,
): string | null {
  if (input.length > maxLength * 3 || /\p{C}/u.test(input)) {
    return null;
  }

  const value = input.normalize('NFC').trim().replace(/\s+/gu, ' ');

  if (value.length > maxLength || (required && value.length === 0)) {
    return null;
  }

  return value;
}

export function isValidDateOfBirth(value: string, now: number): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  // Reject impossible calendar dates.

  if (parsed.toISOString().slice(0, 10) !== value) {
    return false;
  }

  const today = new Date(now).toISOString().slice(0, 10);

  return value <= today;
}
