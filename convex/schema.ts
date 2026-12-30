import { defineSchema, defineTable } from 'convex/server';

import { v } from 'convex/values';
import { notificationsTable } from './notifications/table';
import { personalDetailsTable } from './profile/table';

/* ========================================
   NETRO AI — ACCOUNT ROLES
======================================== */

export const userRole = v.union(
  v.literal('investor'),
  v.literal('admin'),
  v.literal('super_admin'),
);

/* ========================================
   ACCOUNT STATUS
======================================== */

export const accountStatus = v.union(
  v.literal('active'),
  v.literal('suspended'),
  v.literal('closed'),
);

/* ========================================
   EMAIL VERIFICATION PURPOSE
======================================== */

export const verificationPurpose = v.union(
  v.literal('register'),
  v.literal('login'),
);

/* ========================================
   VERIFICATION STATUS
======================================== */

export const verificationStatus = v.union(
  v.literal('pending'),
  v.literal('consumed'),
  v.literal('invalidated'),
  v.literal('locked'),
  v.literal('expired'),
);

/* ========================================
   EMAIL DELIVERY STATUS
======================================== */

export const deliveryStatus = v.union(
  v.literal('pending'),
  v.literal('sent'),
  v.literal('failed'),
);

/* ========================================
   SESSION REVOCATION REASONS
======================================== */

export const sessionRevocationReason = v.union(
  v.literal('logout'),
  v.literal('logout_all'),
  v.literal('expired'),
  v.literal('security'),
  v.literal('account_suspended'),
  v.literal('account_closed'),
  v.literal('admin_action'),
);

/* ========================================
   AUTHENTICATION RATE LIMIT SCOPES
======================================== */

export const rateLimitScope = v.union(
  v.literal('otp_request_email'),
  v.literal('otp_request_ip'),
  v.literal('otp_verify_email'),
  v.literal('otp_verify_ip'),
  v.literal('session_refresh'),

  // Application-wide authentication limits.
  v.literal('otp_request_global'),
  v.literal('otp_request_daily_global'),
  v.literal('otp_verify_global'),
);

/* ========================================
   NETRO AI — DATABASE SCHEMA
======================================== */

export default defineSchema({
  /* ======================================
     USERS
  ====================================== */

  users: defineTable({
    // Normalized account email.
    email: v.string(),

    // Optional personal information.
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    avatarStorageId: v.optional(v.id('_storage')),
    lastAvatarUploadAttemptAt: v.optional(v.number()),

    // Permissions and account status.
    role: userRole,
    status: accountStatus,

    // Email ownership verification.
    emailVerifiedAt: v.number(),

    // Onboarding.
    profileCompleted: v.boolean(),

    developmentConsentAt: v.optional(v.number()),
    developmentConsentVersion: v.optional(v.string()),

    // Account timestamps.
    createdAt: v.number(),
    updatedAt: v.number(),

    lastLoginAt: v.optional(v.number()),

    // Account restrictions.
    suspendedAt: v.optional(v.number()),
    closedAt: v.optional(v.number()),
  })
    .index('by_email', ['email'])
    .index('by_role', ['role'])
    .index('by_status', ['status']),

  /* ======================================
     AUTHENTICATED SESSIONS
  ====================================== */

  sessions: defineTable({
    // Account associated with this session.
    userId: v.id('users'),

    // Digest of a cryptographically secure
    // random session secret.
    tokenHash: v.string(),

    // Session timestamps.
    createdAt: v.number(),
    expiresAt: v.number(),
    lastActiveAt: v.number(),

    // Optional device information.
    deviceName: v.optional(v.string()),
    userAgent: v.optional(v.string()),

    // Session revocation.
    revokedAt: v.optional(v.number()),

    revocationReason: v.optional(sessionRevocationReason),
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_user', ['userId'])
    .index('by_expires_at', ['expiresAt']),

  /* ======================================
     EMAIL VERIFICATION CHALLENGES
  ====================================== */

  emailVerifications: defineTable({
    // Random, opaque challenge identifier.
    challengeId: v.string(),

    // Email address associated with the OTP.
    email: v.string(),

    // Registration or login.
    purpose: verificationPurpose,

    // Keyed cryptographic digest of the OTP.
    codeHash: v.string(),

    // Identifies the server-side HMAC key.
    keyVersion: v.number(),

    // Failed verification attempts.
    attempts: v.number(),
    maxAttempts: v.number(),

    // Challenge lifecycle.
    status: verificationStatus,

    // Email delivery lifecycle.
    deliveryStatus,

    // Challenge timestamps.
    createdAt: v.number(),
    expiresAt: v.number(),

    sentAt: v.optional(v.number()),
    consumedAt: v.optional(v.number()),
    invalidatedAt: v.optional(v.number()),

    // Optional email provider reference.
    resendMessageId: v.optional(v.string()),
  })
    .index('by_challenge_id', ['challengeId'])
    .index('by_email_purpose', ['email', 'purpose'])
    .index('by_email_purpose_status', ['email', 'purpose', 'status'])
    .index('by_expires_at', ['expiresAt']),

  /* ======================================
     AUTHENTICATION RATE LIMITS
  ====================================== */

  authRateLimits: defineTable({
    // Type of authentication operation.
    scope: rateLimitScope,

    // Keyed digest of the relevant
    // email, IP address or session identifier.
    identifierHash: v.string(),

    // Rate limit counter.
    count: v.number(),

    // Rate limit window.
    windowStartedAt: v.number(),
    windowExpiresAt: v.number(),

    // Optional temporary restriction.
    blockedUntil: v.optional(v.number()),

    // Record cleanup timestamp.
    expiresAt: v.number(),

    updatedAt: v.number(),
  })
    .index('by_scope_identifier', ['scope', 'identifierHash'])
    .index('by_expires_at', ['expiresAt']),

  notifications: notificationsTable,

  personalDetails: personalDetailsTable,
});
