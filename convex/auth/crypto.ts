import type { AuthPurpose } from './policy';

const encoder = new TextEncoder();

/* ========================================
   LOAD HMAC KEY
======================================== */

async function importHmacKey(secret: string | undefined) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error('Authentication secret is missing or invalid.');
  }

  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    {
      name: 'HMAC',
      hash: 'SHA-256',
    },
    false,
    ['sign', 'verify'],
  );
}

/* ========================================
   HEX CONVERSION
======================================== */

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

function fromHex(hex: string) {
  if (!/^[a-f0-9]{64}$/i.test(hex)) {
    throw new Error('Invalid authentication digest.');
  }

  const bytes = new Uint8Array(32);

  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }

  return bytes;
}

/* ========================================
   OTP DIGEST INPUT
======================================== */

interface OtpDigestInput {
  challengeId: string;
  email: string;
  purpose: AuthPurpose;
  code: string;
}

function otpPayload(input: OtpDigestInput) {
  return encoder.encode(
    JSON.stringify([
      'netro-otp-v1',
      input.challengeId,
      input.email,
      input.purpose,
      input.code,
    ]),
  );
}

/* ========================================
   GENERATE PROTECTED OTP DIGEST
======================================== */

export async function hashOtp(input: OtpDigestInput) {
  const key = await importHmacKey(process.env.AUTH_OTP_SECRET);

  const signature = await crypto.subtle.sign('HMAC', key, otpPayload(input));

  return toHex(signature);
}

/* ========================================
   VERIFY PROTECTED OTP DIGEST
======================================== */

export async function verifyOtpDigest(
  input: OtpDigestInput,
  storedHash: string,
) {
  const key = await importHmacKey(process.env.AUTH_OTP_SECRET);

  return crypto.subtle.verify(
    'HMAC',
    key,
    fromHex(storedHash),
    otpPayload(input),
  );
}

/* ========================================
   PROTECT RATE-LIMIT IDENTIFIERS
======================================== */

export async function hashRateLimitIdentifier(identifier: string) {
  const key = await importHmacKey(process.env.AUTH_RATE_LIMIT_SECRET);

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(JSON.stringify(['netro-rate-limit-v1', identifier])),
  );

  return toHex(signature);
}
