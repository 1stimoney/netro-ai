import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const withdrawalBeneficiaryStatus = v.union(
  v.literal('pending_verification'),
  v.literal('verified'),
  v.literal('verification_failed'),
  v.literal('disabled'),
);

export const withdrawalBeneficiaryEventType = v.union(
  v.literal('created'),
  v.literal('verification_succeeded'),
  v.literal('verification_failed'),
  v.literal('disabled'),
);

export const withdrawalBeneficiariesTable = defineTable({
  userId: v.id('users'),
  assetId: v.id('walletAssets'),

  countryCode: v.string(),
  currency: v.literal('USD'),

  bankName: v.string(),
  bankCode: v.string(),
  accountHolderName: v.string(),

  // Account number is encrypted at application level.
  // Plaintext is never persisted in this table.
  accountNumberCiphertext: v.string(),
  accountNumberIv: v.string(),
  accountNumberLast4: v.string(),
  accountNumberFingerprint: v.string(),
  encryptionKeyVersion: v.number(),

  status: withdrawalBeneficiaryStatus,

  requestKey: v.string(),

  verificationProvider: v.optional(v.literal('mock')),
  verificationMethod: v.optional(v.literal('synthetic_account_shape')),
  verificationReference: v.optional(v.string()),
  verificationAttempts: v.number(),
  lastVerificationAttemptAt: v.optional(v.number()),
  verifiedAt: v.optional(v.number()),

  createdAt: v.number(),
  updatedAt: v.number(),
  disabledAt: v.optional(v.number()),
})
  .index('by_user', ['userId'])
  .index('by_user_status', ['userId', 'status'])
  .index('by_user_fingerprint', ['userId', 'accountNumberFingerprint'])
  .index('by_user_request_key', ['userId', 'requestKey'])
  .index('by_asset', ['assetId']);

export const withdrawalBeneficiaryEventsTable = defineTable({
  beneficiaryId: v.id('withdrawalBeneficiaries'),
  userId: v.id('users'),
  actorUserId: v.id('users'),

  event: withdrawalBeneficiaryEventType,
  reasonCode: v.optional(v.string()),

  provider: v.optional(v.literal('mock')),
  providerReference: v.optional(v.string()),

  createdAt: v.number(),
})
  .index('by_beneficiary', ['beneficiaryId'])
  .index('by_user', ['userId']);
