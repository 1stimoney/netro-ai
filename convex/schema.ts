import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

import { notificationsTable } from './notifications/table';
import { personalDetailsTable } from './profile/table';
import { profileActivityEventsTable } from './profile/activity_table';

import {
  kycApplicationsTable,
  kycDocumentsTable,
  kycReviewEventsTable,
} from './kyc/table';

import {
  walletAssetsTable,
  walletsTable,
  ledgerAccountsTable,
} from './wallet/table';

import {
  ledgerPostingsTable,
  ledgerTransactionsTable,
} from './wallet/ledger_table';

import {
  depositsTable,
  mockPaymentReceiptsTable,
  paymentVerificationsTable,
} from './payments/table';

import { flutterwaveDepositsTable } from './payments/flutterwave_table';

import {
  mockSettlementStatementsTable,
  settlementReconciliationsTable,
} from './payments/settlement_table';

import {
  withdrawalBeneficiariesTable,
  withdrawalBeneficiaryEventsTable,
} from './withdrawals/table';

import {
  withdrawalRequestsTable,
  withdrawalRequestEventsTable,
} from './withdrawals/requests_table';

import { withdrawalSettingsTable } from './withdrawals/settings_table';

import {
  investmentProductsTable,
  investmentsTable,
  investmentReturnsTable,
} from './investments/table';

export const userRole = v.union(
  v.literal('investor'),
  v.literal('admin'),
  v.literal('super_admin'),
);

export const accountStatus = v.union(
  v.literal('active'),
  v.literal('suspended'),
  v.literal('closed'),
);

export const verificationPurpose = v.union(
  v.literal('register'),
  v.literal('login'),
);

export const verificationStatus = v.union(
  v.literal('pending'),
  v.literal('consumed'),
  v.literal('invalidated'),
  v.literal('locked'),
  v.literal('expired'),
);

export const deliveryStatus = v.union(
  v.literal('pending'),
  v.literal('sent'),
  v.literal('failed'),
);

export const sessionRevocationReason = v.union(
  v.literal('logout'),
  v.literal('logout_all'),
  v.literal('expired'),
  v.literal('security'),
  v.literal('account_suspended'),
  v.literal('account_closed'),
  v.literal('admin_action'),
);

export const rateLimitScope = v.union(
  v.literal('otp_request_email'),
  v.literal('otp_request_ip'),
  v.literal('otp_verify_email'),
  v.literal('otp_verify_ip'),
  v.literal('session_refresh'),
  v.literal('otp_request_global'),
  v.literal('otp_request_daily_global'),
  v.literal('otp_verify_global'),
);

export default defineSchema({
  /* USERS */

  users: defineTable({
    email: v.string(),

    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),

    avatarStorageId: v.optional(v.id('_storage')),
    lastAvatarUploadAttemptAt: v.optional(v.number()),

    role: userRole,
    status: accountStatus,

    emailVerifiedAt: v.number(),
    profileCompleted: v.boolean(),

    developmentConsentAt: v.optional(v.number()),
    developmentConsentVersion: v.optional(v.string()),

    createdAt: v.number(),
    updatedAt: v.number(),

    lastLoginAt: v.optional(v.number()),

    suspendedAt: v.optional(v.number()),
    closedAt: v.optional(v.number()),
  })
    .index('by_email', ['email'])
    .index('by_role', ['role'])
    .index('by_status', ['status']),

  /* SESSIONS */

  sessions: defineTable({
    userId: v.id('users'),

    tokenHash: v.string(),

    createdAt: v.number(),
    expiresAt: v.number(),
    lastActiveAt: v.number(),

    deviceName: v.optional(v.string()),
    userAgent: v.optional(v.string()),

    revokedAt: v.optional(v.number()),
    revocationReason: v.optional(sessionRevocationReason),
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_user', ['userId'])
    .index('by_expires_at', ['expiresAt'])
    .index('by_user_active_expiry', ['userId', 'revokedAt', 'expiresAt']),

  /* EMAIL VERIFICATION */

  emailVerifications: defineTable({
    challengeId: v.string(),
    email: v.string(),

    purpose: verificationPurpose,

    codeHash: v.string(),
    keyVersion: v.number(),

    attempts: v.number(),
    maxAttempts: v.number(),

    status: verificationStatus,
    deliveryStatus,

    createdAt: v.number(),
    expiresAt: v.number(),

    sentAt: v.optional(v.number()),
    consumedAt: v.optional(v.number()),
    invalidatedAt: v.optional(v.number()),
    resendMessageId: v.optional(v.string()),
  })
    .index('by_challenge_id', ['challengeId'])
    .index('by_email_purpose', ['email', 'purpose'])
    .index('by_email_purpose_status', ['email', 'purpose', 'status'])
    .index('by_expires_at', ['expiresAt']),

  /* RATE LIMITS */

  authRateLimits: defineTable({
    scope: rateLimitScope,
    identifierHash: v.string(),

    count: v.number(),

    windowStartedAt: v.number(),
    windowExpiresAt: v.number(),

    blockedUntil: v.optional(v.number()),

    expiresAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_scope_identifier', ['scope', 'identifierHash'])
    .index('by_expires_at', ['expiresAt']),

  /* NOTIFICATIONS */

  notifications: notificationsTable,

  /* PROFILE */

  personalDetails: personalDetailsTable,
  profileActivityEvents: profileActivityEventsTable,

  /* KYC */

  kycApplications: kycApplicationsTable,
  kycDocuments: kycDocumentsTable,
  kycReviewEvents: kycReviewEventsTable,

  /* WALLET AND LEDGER */

  walletAssets: walletAssetsTable,
  wallets: walletsTable,
  ledgerAccounts: ledgerAccountsTable,
  ledgerTransactions: ledgerTransactionsTable,
  ledgerPostings: ledgerPostingsTable,

  /* PAYMENTS */

  deposits: depositsTable,
  flutterwaveDeposits: flutterwaveDepositsTable,
  mockPaymentReceipts: mockPaymentReceiptsTable,
  paymentVerifications: paymentVerificationsTable,

  /* SETTLEMENT */

  mockSettlementStatements: mockSettlementStatementsTable,
  settlementReconciliations: settlementReconciliationsTable,

  /* WITHDRAWALS */

  withdrawalBeneficiaries: withdrawalBeneficiariesTable,
  withdrawalBeneficiaryEvents: withdrawalBeneficiaryEventsTable,
  withdrawalRequests: withdrawalRequestsTable,
  withdrawalRequestEvents: withdrawalRequestEventsTable,
  withdrawalSettings: withdrawalSettingsTable,

  /* INVESTMENTS */

  investmentProducts: investmentProductsTable,
  investments: investmentsTable,
  investmentReturns: investmentReturnsTable,
});
