import { v } from 'convex/values';

/* ========================================
   NETRO AI — AUTHENTICATION POLICIES
======================================== */

export const AUTH_POLICY = {
  otpLength: 6,
  otpValidityMs: 5 * 60 * 1000,
  resendCooldownMs: 60 * 1000,
  maxOtpAttempts: 5,

  requestWindowMs: 15 * 60 * 1000,
  maxRequestsPerWindow: 5,

  verifyWindowMs: 15 * 60 * 1000,
  maxVerificationsPerWindow: 10,

  globalRequestWindowMs: 15 * 60 * 1000,
  maxGlobalRequests: 20,

  globalDailyWindowMs: 24 * 60 * 60 * 1000,
  maxGlobalDailyRequests: 50,

  globalVerifyWindowMs: 15 * 60 * 1000,
  maxGlobalVerifications: 100,

  developmentConsentVersion: 'dev-v1',

  keyVersion: 1,
} as const;

/* ========================================
   AUTHENTICATION PURPOSE
======================================== */

export const purposeValidator = v.union(
  v.literal('register'),
  v.literal('login'),
);

export type AuthPurpose = 'register' | 'login';

/* ========================================
   EMAIL NORMALIZATION
======================================== */

export function normalizeEmail(input: string) {
  return input.trim().toLowerCase();
}

export function isValidEmail(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/* ========================================
   AUTHENTICATION AVAILABILITY
======================================== */

export function isAuthEmailAllowed(input: string) {
  const email = normalizeEmail(input);

  if (!isValidEmail(email)) {
    return false;
  }

  const mode = process.env.AUTH_REGISTRATION_MODE ?? 'test_only';

  if (mode === 'production' || mode === 'login_only') {
    return true;
  }

  if (mode === 'multi_user_dev') {
    return process.env.AUTH_SESSION_PREVIEW_ENABLED === 'true';
  }

  if (mode === 'test_only') {
    const allowedEmail = normalizeEmail(process.env.AUTH_TEST_EMAIL ?? '');

    return Boolean(allowedEmail) && email === allowedEmail;
  }

  // Unknown configuration: deny access.
  return false;
}

/* ========================================
   REGISTRATION AVAILABILITY
======================================== */

export function isRegistrationAllowed(input: string) {
  const mode = process.env.AUTH_REGISTRATION_MODE ?? 'test_only';

  if (mode === 'login_only') {
    return false;
  }

  return isAuthEmailAllowed(input);
}

export function assertRegistrationAllowed(email: string) {
  if (!isRegistrationAllowed(email)) {
    throw new Error('Registration is unavailable.');
  }
}

/* ========================================
   ENFORCE AUTHENTICATION AVAILABILITY
======================================== */

export function assertAuthEmailAllowed(email: string) {
  if (!isAuthEmailAllowed(email)) {
    throw new Error('Authentication is unavailable.');
  }
}

/* ========================================
   OTP FORMAT VALIDATION
======================================== */

export function isValidOtp(code: string) {
  return /^\d{6}$/.test(code);
}
