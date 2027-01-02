import { internalMutation, type MutationCtx } from '../_generated/server';

import { v } from 'convex/values';

import { createSession } from './sessions';

import {
  AUTH_POLICY,
  purposeValidator,
  assertAuthEmailAllowed,
  assertRegistrationAllowed,
  normalizeEmail,
  isValidEmail,
  isValidOtp,
} from './policy';

import { hashRateLimitIdentifier, verifyOtpDigest } from './crypto';

/* ========================================
   AUTHENTICATION RATE LIMITER
======================================== */

type RateScope =
  | 'otp_request_email'
  | 'otp_verify_email'
  | 'otp_request_global'
  | 'otp_request_daily_global'
  | 'otp_verify_global';

const RATE_RULES = {
  otp_request_email: {
    limit: AUTH_POLICY.maxRequestsPerWindow,
    windowMs: AUTH_POLICY.requestWindowMs,
  },

  otp_verify_email: {
    limit: AUTH_POLICY.maxVerificationsPerWindow,
    windowMs: AUTH_POLICY.verifyWindowMs,
  },

  otp_request_global: {
    limit: AUTH_POLICY.maxGlobalRequests,
    windowMs: AUTH_POLICY.globalRequestWindowMs,
  },

  otp_request_daily_global: {
    limit: AUTH_POLICY.maxGlobalDailyRequests,
    windowMs: AUTH_POLICY.globalDailyWindowMs,
  },

  otp_verify_global: {
    limit: AUTH_POLICY.maxGlobalVerifications,
    windowMs: AUTH_POLICY.globalVerifyWindowMs,
  },
} satisfies Record<
  RateScope,
  {
    limit: number;
    windowMs: number;
  }
>;

async function consumeRateLimit(
  ctx: MutationCtx,
  scope: RateScope,
  identifier: string,
  now: number,
) {
  const { limit, windowMs } = RATE_RULES[scope];

  const identifierHash = await hashRateLimitIdentifier(identifier);

  const existing = await ctx.db
    .query('authRateLimits')
    .withIndex('by_scope_identifier', (q) =>
      q.eq('scope', scope).eq('identifierHash', identifierHash),
    )
    .unique();

  /* CREATE FIRST RATE-LIMIT WINDOW */

  if (!existing) {
    const expiresAt = now + windowMs;

    await ctx.db.insert('authRateLimits', {
      scope,
      identifierHash,
      count: 1,
      windowStartedAt: now,
      windowExpiresAt: expiresAt,
      expiresAt,
      updatedAt: now,
    });

    return {
      allowed: true,
      retryAt: expiresAt,
    };
  }

  /* RESET AN EXPIRED WINDOW */

  if (now >= existing.windowExpiresAt) {
    const expiresAt = now + windowMs;

    await ctx.db.patch(existing._id, {
      count: 1,
      windowStartedAt: now,
      windowExpiresAt: expiresAt,
      blockedUntil: undefined,
      expiresAt,
      updatedAt: now,
    });

    return {
      allowed: true,
      retryAt: expiresAt,
    };
  }

  /* REJECT REQUESTS ABOVE THE LIMIT */

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAt: existing.windowExpiresAt,
    };
  }

  /* RECORD ALLOWED ATTEMPT */

  await ctx.db.patch(existing._id, {
    count: existing.count + 1,
    updatedAt: now,
  });

  return {
    allowed: true,
    retryAt: existing.windowExpiresAt,
  };
}

/* ========================================
   RESERVE A VERIFICATION CHALLENGE
======================================== */

export const reserve = internalMutation({
  args: {
    email: v.string(),

    purpose: purposeValidator,

    challengeId: v.string(),

    codeHash: v.string(),
  },

  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);

    if (args.purpose === 'register') {
      assertRegistrationAllowed(email);
    } else {
      assertAuthEmailAllowed(email);
    }

    if (
      !isValidEmail(email) ||
      email !== args.email ||
      !/^[a-f0-9]{64}$/i.test(args.codeHash)
    ) {
      throw new Error('Invalid challenge data.');
    }

    const now = Date.now();

    /* RESEND COOLDOWN ACROSS BOTH PURPOSES */

    const purposes = ['register', 'login'] as const;

    let latestRequestAt = 0;

    for (const purpose of purposes) {
      const previous = await ctx.db
        .query('emailVerifications')
        .withIndex('by_email_purpose', (q) =>
          q.eq('email', email).eq('purpose', purpose),
        )
        .order('desc')
        .first();

      if (previous) {
        latestRequestAt = Math.max(latestRequestAt, previous.createdAt);
      }
    }

    const resendAvailableAt = latestRequestAt + AUTH_POLICY.resendCooldownMs;

    if (now < resendAvailableAt) {
      return {
        ok: false,
        reason: 'cooldown',
        retryAt: resendAvailableAt,
      } as const;
    }

    /* APPLY REQUEST RATE LIMIT */

    const rate = await consumeRateLimit(ctx, 'otp_request_email', email, now);

    if (!rate.allowed) {
      return {
        ok: false,
        reason: 'rate_limited',
        retryAt: rate.retryAt,
      } as const;
    }

    /* APPLICATION-WIDE OTP REQUEST LIMITS */

    const globalRate = await consumeRateLimit(
      ctx,
      'otp_request_global',
      'netro-global',
      now,
    );

    if (!globalRate.allowed) {
      return {
        ok: false,
        reason: 'rate_limited',
        retryAt: globalRate.retryAt,
      } as const;
    }

    /* APPLICATION-WIDE DAILY EMAIL ALLOWANCE */

    const dailyRate = await consumeRateLimit(
      ctx,
      'otp_request_daily_global',
      'netro-global',
      now,
    );

    if (!dailyRate.allowed) {
      return {
        ok: false,
        reason: 'rate_limited',
        retryAt: dailyRate.retryAt,
      } as const;
    }

    /* INVALIDATE ALL PREVIOUS PENDING CODES */

    for (const purpose of purposes) {
      const pending = await ctx.db
        .query('emailVerifications')
        .withIndex('by_email_purpose_status', (q) =>
          q.eq('email', email).eq('purpose', purpose).eq('status', 'pending'),
        )
        .collect();

      for (const challenge of pending) {
        await ctx.db.patch(challenge._id, {
          status: 'invalidated',
          invalidatedAt: now,
        });
      }
    }

    /* CREATE NEW CHALLENGE */

    const expiresAt = now + AUTH_POLICY.otpValidityMs;

    await ctx.db.insert('emailVerifications', {
      challengeId: args.challengeId,

      email,
      purpose: args.purpose,

      codeHash: args.codeHash,
      keyVersion: AUTH_POLICY.keyVersion,

      attempts: 0,
      maxAttempts: AUTH_POLICY.maxOtpAttempts,

      status: 'pending',
      deliveryStatus: 'pending',

      createdAt: now,
      expiresAt,
    });

    return {
      ok: true,

      challengeId: args.challengeId,

      expiresAt,

      resendAvailableAt: now + AUTH_POLICY.resendCooldownMs,
    } as const;
  },
});

/* ========================================
   RECORD EMAIL DELIVERY RESULT
======================================== */

export const recordDelivery = internalMutation({
  args: {
    challengeId: v.string(),

    messageId: v.optional(v.string()),
  },

  handler: async (ctx, args) => {
    const challenge = await ctx.db
      .query('emailVerifications')
      .withIndex('by_challenge_id', (q) =>
        q.eq('challengeId', args.challengeId),
      )
      .unique();

    if (!challenge || challenge.deliveryStatus !== 'pending') {
      return false;
    }

    const now = Date.now();

    /* RESEND REQUEST FAILED */

    if (!args.messageId) {
      await ctx.db.patch(challenge._id, {
        deliveryStatus: 'failed',

        ...(challenge.status === 'pending'
          ? {
              status: 'invalidated' as const,
              invalidatedAt: now,
            }
          : {}),
      });

      return false;
    }

    /* RESEND ACCEPTED THE EMAIL */

    const expired = now >= challenge.expiresAt;

    await ctx.db.patch(challenge._id, {
      deliveryStatus: 'sent',

      resendMessageId: args.messageId,
      sentAt: now,

      ...(expired && challenge.status === 'pending'
        ? {
            status: 'expired' as const,
          }
        : {}),
    });

    return challenge.status === 'pending' && !expired;
  },
});

/* ========================================
   VERIFY AND CONSUME OTP
======================================== */

export const consume = internalMutation({
  args: {
    email: v.string(),
    purpose: purposeValidator,
    challengeId: v.string(),
    code: v.string(),
    sessionTokenHash: v.string(),
    developmentConsent: v.optional(v.boolean()),
  },

  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);

    if (args.purpose === 'register') {
      assertRegistrationAllowed(email);
    } else {
      assertAuthEmailAllowed(email);
    }

    if (args.purpose === 'register' && args.developmentConsent !== true) {
      return {
        ok: false,
        reason: 'invalid_input',
      } as const;
    }

    if (!/^[a-f0-9]{64}$/.test(args.sessionTokenHash)) {
      return {
        ok: false,
        reason: 'invalid_input',
      } as const;
    }

    if (!isValidEmail(email) || !isValidOtp(args.code)) {
      return {
        ok: false,
        reason: 'invalid_input',
      } as const;
    }

    const now = Date.now();

    /* APPLY VERIFICATION RATE LIMIT */

    const rate = await consumeRateLimit(ctx, 'otp_verify_email', email, now);

    if (!rate.allowed) {
      return {
        ok: false,
        reason: 'rate_limited',
        retryAt: rate.retryAt,
      } as const;
    }

    /* APPLICATION-WIDE VERIFICATION LIMIT */

    const globalVerifyRate = await consumeRateLimit(
      ctx,
      'otp_verify_global',
      'netro-global',
      now,
    );

    if (!globalVerifyRate.allowed) {
      return {
        ok: false,
        reason: 'rate_limited',
        retryAt: globalVerifyRate.retryAt,
      } as const;
    }

    /* RETRIEVE CHALLENGE */

    const challenge = await ctx.db
      .query('emailVerifications')
      .withIndex('by_challenge_id', (q) =>
        q.eq('challengeId', args.challengeId),
      )
      .unique();

    /* VALIDATE CHALLENGE OWNERSHIP AND STATE */

    if (
      !challenge ||
      challenge.email !== email ||
      challenge.purpose !== args.purpose ||
      challenge.status !== 'pending' ||
      challenge.deliveryStatus !== 'sent' ||
      challenge.keyVersion !== AUTH_POLICY.keyVersion
    ) {
      return {
        ok: false,
        reason: 'invalid_challenge',
      } as const;
    }

    /* ENFORCE EXPIRATION */

    if (now >= challenge.expiresAt) {
      await ctx.db.patch(challenge._id, {
        status: 'expired',
      });

      return {
        ok: false,
        reason: 'expired',
      } as const;
    }

    /* ENFORCE ATTEMPT LIMIT */

    if (challenge.attempts >= challenge.maxAttempts) {
      await ctx.db.patch(challenge._id, {
        status: 'locked',
      });

      return {
        ok: false,
        reason: 'locked',
      } as const;
    }

    /* CRYPTOGRAPHIC CODE VERIFICATION */

    const valid = await verifyOtpDigest(
      {
        challengeId: challenge.challengeId,
        email: challenge.email,
        purpose: challenge.purpose,
        code: args.code,
      },
      challenge.codeHash,
    );

    /* RECORD FAILED ATTEMPT */

    if (!valid) {
      const attempts = challenge.attempts + 1;

      const locked = attempts >= challenge.maxAttempts;

      await ctx.db.patch(challenge._id, {
        attempts,

        status: locked ? 'locked' : 'pending',
      });

      return {
        ok: false,

        reason: locked ? 'locked' : 'invalid_code',
      } as const;
    }

    /* CONSUME SUCCESSFUL OTP */

    await ctx.db.patch(challenge._id, {
      status: 'consumed',
      consumedAt: now,
    });

    /* LOOK UP USER ACCOUNT */

    const existingUser = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .unique();

    /* ====================================
       REGISTRATION
    ==================================== */

    if (args.purpose === 'register') {
      // Registration must never overwrite
      // an existing account.

      if (existingUser) {
        return {
          ok: false,
          reason: 'account_unavailable',
        } as const;
      }

      const userId = await ctx.db.insert('users', {
        email,

        role: 'investor',
        status: 'active',

        emailVerifiedAt: now,

        profileCompleted: false,
        developmentConsentAt: now,

        developmentConsentVersion: AUTH_POLICY.developmentConsentVersion,

        createdAt: now,
        updatedAt: now,
      });

      const session = await createSession(
        ctx,
        userId,
        args.sessionTokenHash,
        now,
      );

      return {
        ok: true,
        purpose: 'register',
        userId,
        role: 'investor' as const,
        accountCreated: true,

        sessionId: session.sessionId,
        expiresAt: session.expiresAt,
      } as const;
    }

    /* ====================================
       LOGIN
    ==================================== */

    if (
      !existingUser ||
      existingUser.status !== 'active' ||
      (existingUser.role !== 'investor' &&
        existingUser.role !== 'admin' &&
        existingUser.role !== 'super_admin')
    ) {
      return {
        ok: false,
        reason: 'account_unavailable',
      } as const;
    }

    const session = await createSession(
      ctx,
      existingUser._id,
      args.sessionTokenHash,
      now,
    );

    return {
      ok: true,
      purpose: 'login',
      userId: existingUser._id,
      role: existingUser.role,
      accountCreated: false,

      sessionId: session.sessionId,
      expiresAt: session.expiresAt,
    } as const;
  },
});
