'use node';

import { randomInt, randomUUID } from 'node:crypto';

import { v } from 'convex/values';

import { internalAction } from '../_generated/server';

import { internal } from '../_generated/api';

import type { Id } from '../_generated/dataModel';

import {
  AUTH_POLICY,
  purposeValidator,
  normalizeEmail,
  isValidEmail,
  isValidOtp,
  assertAuthEmailAllowed,
  assertRegistrationAllowed,
} from './policy';

import { hashOtp } from './crypto';

import { sendEmail } from '../emails/client';

import { createVerificationEmail } from '../emails/templates/verification';

/* ========================================
   AUTHENTICATION RETURN TYPES
======================================== */

type ChallengeReservationResult =
  | {
      ok: true;
      challengeId: string;
      expiresAt: number;
      resendAvailableAt: number;
    }
  | {
      ok: false;
      reason: 'cooldown' | 'rate_limited';
      retryAt: number;
    };

type RequestOtpResult =
  | ChallengeReservationResult
  | {
      ok: false;
      reason: 'invalid_email' | 'delivery_failed' | 'challenge_unavailable';
      retryAt?: number;
    };

type VerifyOtpResult =
  | {
      ok: true;
      purpose: 'register' | 'login';
      userId: Id<'users'>;
      role: 'investor' | 'admin' | 'super_admin';
      accountCreated: boolean;

      sessionId: Id<'sessions'>;
      expiresAt: number;
    }
  | {
      ok: false;
      reason:
        | 'invalid_input'
        | 'rate_limited'
        | 'invalid_challenge'
        | 'expired'
        | 'locked'
        | 'invalid_code'
        | 'account_unavailable';
      retryAt?: number;
    };

/* ========================================
   CRYPTOGRAPHIC OTP GENERATOR
======================================== */

function generateOtp() {
  return randomInt(0, 1_000_000)
    .toString()
    .padStart(AUTH_POLICY.otpLength, '0');
}

/* ========================================
   REQUEST AUTHENTICATION OTP
======================================== */

export const requestOtp = internalAction({
  args: {
    email: v.string(),

    purpose: purposeValidator,
  },

  handler: async (ctx, args): Promise<RequestOtpResult> => {
    /* NORMALIZE AND VALIDATE EMAIL */

    const email = normalizeEmail(args.email);

    if (!isValidEmail(email)) {
      return {
        ok: false,
        reason: 'invalid_email',
      } as const;
    }

    if (args.purpose === 'register') {
      assertRegistrationAllowed(email);
    } else {
      assertAuthEmailAllowed(email);
    }

    /* GENERATE SECURE OTP AND CHALLENGE ID */

    const code = generateOtp();

    const challengeId = randomUUID();

    /* PROTECT THE OTP */

    const codeHash = await hashOtp({
      challengeId,

      email,

      purpose: args.purpose,

      code,
    });

    /* RESERVE DATABASE CHALLENGE */

    const reservation = await ctx.runMutation(
      internal.auth.challenges.reserve,
      {
        email,

        purpose: args.purpose,

        challengeId,

        codeHash,
      },
    );

    if (!reservation.ok) {
      return reservation;
    }

    /* GENERATE BRANDED EMAIL */

    const emailContent = createVerificationEmail({
      code,

      purpose: args.purpose,

      expiresInMinutes: AUTH_POLICY.otpValidityMs / 60_000,
    });

    /* DELIVER OTP THROUGH RESEND */

    let messageId: string;

    try {
      const result = await sendEmail({
        category: 'auth',

        to: email,

        subject: emailContent.subject,

        html: emailContent.html,

        text: emailContent.text,

        idempotencyKey: `verification-${challengeId}`,
      });

      messageId = result.messageId;
    } catch {
      /* INVALIDATE FAILED DELIVERY */

      await ctx.runMutation(internal.auth.challenges.recordDelivery, {
        challengeId,
      });

      return {
        ok: false,
        reason: 'delivery_failed',

        retryAt: reservation.resendAvailableAt,
      } as const;
    }

    /* RECORD ACCEPTED DELIVERY REQUEST */

    const usable = await ctx.runMutation(
      internal.auth.challenges.recordDelivery,
      {
        challengeId,

        messageId,
      },
    );

    if (!usable) {
      return {
        ok: false,
        reason: 'challenge_unavailable',
      } as const;
    }

    /* RETURN SAFE CHALLENGE INFORMATION */

    return {
      ok: true,

      challengeId,

      expiresAt: reservation.expiresAt,

      resendAvailableAt: reservation.resendAvailableAt,
    } as const;
  },
});

/* ========================================
   VERIFY AUTHENTICATION OTP
======================================== */

/* ========================================
   VERIFY OTP AND ESTABLISH SESSION
======================================== */

export const verifyOtp = internalAction({
  args: {
    email: v.string(),
    purpose: purposeValidator,
    challengeId: v.string(),
    code: v.string(),
    sessionTokenHash: v.string(),

    developmentConsent: v.optional(v.boolean()),
  },

  handler: async (ctx, args): Promise<VerifyOtpResult> => {
    const email = normalizeEmail(args.email);

    if (
      !isValidEmail(email) ||
      !isValidOtp(args.code) ||
      !/^[a-f0-9]{64}$/.test(args.sessionTokenHash)
    ) {
      return {
        ok: false,
        reason: 'invalid_input',
      };
    }

    if (args.purpose === 'register') {
      assertRegistrationAllowed(email);
    } else {
      assertAuthEmailAllowed(email);
    }

    return await ctx.runMutation(internal.auth.challenges.consume, {
      email,
      purpose: args.purpose,
      challengeId: args.challengeId,
      code: args.code,

      sessionTokenHash: args.sessionTokenHash,

      developmentConsent: args.developmentConsent ?? false,
    });
  },
});
