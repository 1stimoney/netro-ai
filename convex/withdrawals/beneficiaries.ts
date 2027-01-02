import {
  query,
  mutation,
  type QueryCtx,
  type MutationCtx,
} from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError, v } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { getUsdSandboxAsset } from '../wallet/usd';
import { readAccountGroup } from '../wallet/accounts';

import { KYC_POLICY } from '../kyc/policy';
import { getKycEligibility } from '../kyc/eligibility';

import { isMockWithdrawalEnabled } from './policy';
import {
  BENEFICIARY_POLICY,
  accountHolderMatchesIdentity,
  normalizeAccountHolderName,
  normalizeAccountNumber,
  normalizeBankCode,
  normalizeBankName,
  normalizeCountryCode,
  validateBeneficiaryRequestKey,
} from './beneficiary_policy';

import {
  decryptBeneficiaryAccount,
  encryptBeneficiaryAccount,
  fingerprintBeneficiaryAccount,
} from './beneficiary_crypto';

type BeneficiaryCtx = QueryCtx | MutationCtx;

const MAX_LIST_ITEMS = 50;

function fail(message: string): never {
  throw new ConvexError(message);
}

function mockBeneficiaryVerificationEnabled(): boolean {
  return (
    isMockWithdrawalEnabled() &&
    process.env.WITHDRAWAL_MOCK_BENEFICIARY_VERIFICATION_ENABLED === 'true'
  );
}

async function latestApplication(
  ctx: BeneficiaryCtx,
  userId: Id<'users'>,
) {
  return await ctx.db
    .query('kycApplications')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .order('desc')
    .first();
}

/**
 * A beneficiary can be created only for an investor whose latest KYC
 * approval still matches the current profile revision and policy.
 */
async function requireApprovedKyc(
  ctx: BeneficiaryCtx,
  user: Doc<'users'>,
) {
  const now = Date.now();
  const application = await latestApplication(ctx, user._id);

  if (
    !application ||
    application.status !== 'approved' ||
    !Number.isFinite(application.reviewedAt) ||
    !application.reviewedAt ||
    application.reviewedAt > now
  ) {
    fail('Approved identity verification is required.');
  }

  const { record, summary } = await getKycEligibility(ctx, user, now);

  const snapshotCurrent =
    record !== null &&
    record.revision === application.profileRevision &&
    application.policyVersion === KYC_POLICY.version &&
    application.identitySnapshot.firstName === user.firstName &&
    application.identitySnapshot.lastName === user.lastName &&
    application.identitySnapshot.email === user.email;

  if (!summary.eligible || !snapshotCurrent) {
    fail('Your approved identity verification is no longer current.');
  }

  return application;
}

/**
 * Beneficiary management is available only for an active, provisioned
 * USD_TEST wallet. It never accepts a client-supplied asset identifier.
 */
async function requireUsdWallet(
  ctx: BeneficiaryCtx,
  user: Doc<'users'>,
) {
  const wallet = await ctx.db
    .query('wallets')
    .withIndex('by_user', (q) => q.eq('userId', user._id))
    .unique();

  if (!wallet || wallet.status !== 'active') {
    fail('An active investor wallet is required.');
  }

  const asset = await getUsdSandboxAsset(ctx);

  if (!asset || asset.status !== 'enabled') {
    fail('The USD_TEST asset is unavailable.');
  }

  const accounts = await readAccountGroup(ctx, asset._id, wallet._id);

  if (!accounts) {
    fail('Prepare your USD_TEST wallet before adding a beneficiary.');
  }

  return { wallet, asset };
}

function identityName(application: Doc<'kycApplications'>) {
  return {
    firstName: application.identitySnapshot.firstName,
    lastName: application.identitySnapshot.lastName,
  };
}

function sameBeneficiaryRequest(
  existing: Doc<'withdrawalBeneficiaries'>,
  input: {
    fingerprint: string;
    countryCode: string;
    bankName: string;
    bankCode: string;
    accountHolderName: string;
  },
) {
  return (
    existing.accountNumberFingerprint === input.fingerprint &&
    existing.countryCode === input.countryCode &&
    existing.bankName === input.bankName &&
    existing.bankCode === input.bankCode &&
    existing.accountHolderName === input.accountHolderName
  );
}

/**
 * Investor-owned beneficiary list.
 *
 * Ciphertext, IV, fingerprints, encryption versions and full account
 * numbers are intentionally excluded from the returned object.
 */
export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) return null;

    const records = await ctx.db
      .query('withdrawalBeneficiaries')
      .withIndex('by_user', (q) => q.eq('userId', identity.user._id))
      .order('desc')
      .take(MAX_LIST_ITEMS);

    return {
      currency: BENEFICIARY_POLICY.currency,
      verificationMode: BENEFICIARY_POLICY.verificationMode,
      beneficiaries: records.map((record) => ({
        id: record._id,
        countryCode: record.countryCode,
        currency: record.currency,
        bankName: record.bankName,
        bankCode: record.bankCode,
        accountHolderName: record.accountHolderName,
        maskedAccountNumber: `•••• ${record.accountNumberLast4}`,
        status: record.status,
        verificationProvider: record.verificationProvider ?? null,
        verificationReference: record.verificationReference ?? null,
        verifiedAt: record.verifiedAt ?? null,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        disabledAt: record.disabledAt ?? null,
      })),
    };
  },
});

/**
 * Create an immutable beneficiary record.
 *
 * The request key makes retries safe. Beneficiary details cannot be edited:
 * disable the old record and create a new one instead.
 */
export const create = mutation({
  args: {
    requestKey: v.string(),
    countryCode: v.string(),
    bankName: v.string(),
    bankCode: v.string(),
    accountHolderName: v.string(),
    accountNumber: v.string(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    if (!mockBeneficiaryVerificationEnabled()) {
      fail('Sandbox beneficiary verification is disabled.');
    }

    validateBeneficiaryRequestKey(args.requestKey);

    const application = await requireApprovedKyc(ctx, user);
    const { asset } = await requireUsdWallet(ctx, user);

    const countryCode = normalizeCountryCode(args.countryCode);
    const bankName = normalizeBankName(args.bankName);
    const bankCode = normalizeBankCode(args.bankCode);
    const accountHolderName = normalizeAccountHolderName(
      args.accountHolderName,
    );
    const accountNumber = normalizeAccountNumber(args.accountNumber);

    const legalName = identityName(application);

    if (
      !accountHolderMatchesIdentity(
        accountHolderName,
        legalName.firstName,
        legalName.lastName,
      )
    ) {
      fail('Third-party beneficiaries are not supported.');
    }

    const fingerprint = await fingerprintBeneficiaryAccount({
      accountNumber,
      userId: user._id,
      countryCode,
      bankCode,
    });

    const requestInput = {
      fingerprint,
      countryCode,
      bankName,
      bankCode,
      accountHolderName,
    };

    const byRequestKey = await ctx.db
      .query('withdrawalBeneficiaries')
      .withIndex('by_user_request_key', (q) =>
        q.eq('userId', user._id).eq('requestKey', args.requestKey),
      )
      .unique();

    if (byRequestKey) {
      if (!sameBeneficiaryRequest(byRequestKey, requestInput)) {
        fail('Beneficiary request key was reused with different details.');
      }

      return {
        ok: true as const,
        beneficiaryId: byRequestKey._id,
        status: byRequestKey.status,
        duplicate: true as const,
      };
    }

    const duplicateAccount = await ctx.db
      .query('withdrawalBeneficiaries')
      .withIndex('by_user_fingerprint', (q) =>
        q.eq('userId', user._id).eq('accountNumberFingerprint', fingerprint),
      )
      .unique();

    if (duplicateAccount) {
      if (
        !sameBeneficiaryRequest(duplicateAccount, requestInput) ||
        duplicateAccount.status === 'disabled'
      ) {
        fail('This bank account is already registered or was disabled.');
      }

      return {
        ok: true as const,
        beneficiaryId: duplicateAccount._id,
        status: duplicateAccount.status,
        duplicate: true as const,
      };
    }

    const activeRecords = await Promise.all(
      (
        [
          'pending_verification',
          'verified',
          'verification_failed',
        ] as const
      ).map((status) =>
        ctx.db
          .query('withdrawalBeneficiaries')
          .withIndex('by_user_status', (q) =>
            q.eq('userId', user._id).eq('status', status),
          )
          .take(BENEFICIARY_POLICY.maximumActiveBeneficiaries + 1),
      ),
    );

    const activeCount = activeRecords.reduce(
      (total, records) => total + records.length,
      0,
    );

    if (activeCount >= BENEFICIARY_POLICY.maximumActiveBeneficiaries) {
      fail('You have reached the beneficiary account limit.');
    }

    const encrypted = await encryptBeneficiaryAccount({
      accountNumber,
      userId: user._id,
      countryCode,
      bankCode,
    });

    const now = Date.now();

    const beneficiaryId = await ctx.db.insert('withdrawalBeneficiaries', {
      userId: user._id,
      assetId: asset._id,

      countryCode,
      currency: 'USD',

      bankName,
      bankCode,
      accountHolderName,

      accountNumberCiphertext: encrypted.ciphertext,
      accountNumberIv: encrypted.iv,
      accountNumberLast4: accountNumber.slice(-4),
      accountNumberFingerprint: fingerprint,
      encryptionKeyVersion: encrypted.keyVersion,

      status: 'pending_verification',

      requestKey: args.requestKey,

      verificationAttempts: 0,

      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert('withdrawalBeneficiaryEvents', {
      beneficiaryId,
      userId: user._id,
      actorUserId: user._id,
      event: 'created',
      reasonCode: 'investor_created',
      createdAt: now,
    });

    return {
      ok: true as const,
      beneficiaryId,
      status: 'pending_verification' as const,
      duplicate: false as const,
    };
  },
});

/**
 * Simulated verification is deliberately not represented as a real bank
 * account ownership check. It verifies encryption integrity, stored account
 * formatting, and the KYC name match in the sandbox only.
 */
export const verify = mutation({
  args: {
    beneficiaryId: v.id('withdrawalBeneficiaries'),
    expectedUpdatedAt: v.number(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    if (!mockBeneficiaryVerificationEnabled()) {
      fail('Sandbox beneficiary verification is disabled.');
    }

    const beneficiary = await ctx.db.get(args.beneficiaryId);

    if (!beneficiary || beneficiary.userId !== user._id) {
      fail('Beneficiary account unavailable.');
    }

    if (beneficiary.status === 'verified') {
      return {
        ok: true as const,
        status: 'verified' as const,
        duplicate: true as const,
        verificationMode: 'simulated' as const,
      };
    }

    if (beneficiary.status === 'disabled') {
      fail('A disabled beneficiary cannot be verified.');
    }

    if (beneficiary.updatedAt !== args.expectedUpdatedAt) {
      fail('The beneficiary changed. Refresh and try again.');
    }

    if (
      beneficiary.status !== 'pending_verification' &&
      beneficiary.status !== 'verification_failed'
    ) {
      fail('The beneficiary is not eligible for verification.');
    }

    if (
      beneficiary.verificationAttempts >=
      BENEFICIARY_POLICY.maximumVerificationAttempts
    ) {
      fail('The beneficiary verification attempt limit has been reached.');
    }

    const now = Date.now();

    if (
      beneficiary.lastVerificationAttemptAt !== undefined &&
      now - beneficiary.lastVerificationAttemptAt <
        BENEFICIARY_POLICY.verificationCooldownMs
    ) {
      fail('Wait before retrying beneficiary verification.');
    }

    const application = await requireApprovedKyc(ctx, user);
    await requireUsdWallet(ctx, user);

    const legalName = identityName(application);

    if (
      !accountHolderMatchesIdentity(
        beneficiary.accountHolderName,
        legalName.firstName,
        legalName.lastName,
      )
    ) {
      fail('The beneficiary name no longer matches approved identity.');
    }

    const accountNumber = await decryptBeneficiaryAccount({
      ciphertext: beneficiary.accountNumberCiphertext,
      iv: beneficiary.accountNumberIv,
      keyVersion: beneficiary.encryptionKeyVersion,
      userId: user._id,
      countryCode: beneficiary.countryCode,
      bankCode: beneficiary.bankCode,
    });

    const normalizedAccountNumber = normalizeAccountNumber(accountNumber);

    const fingerprint = await fingerprintBeneficiaryAccount({
      accountNumber: normalizedAccountNumber,
      userId: user._id,
      countryCode: beneficiary.countryCode,
      bankCode: beneficiary.bankCode,
    });

    const integrityValid =
      fingerprint === beneficiary.accountNumberFingerprint &&
      normalizedAccountNumber.slice(-4) === beneficiary.accountNumberLast4;

    const verificationAttempts = beneficiary.verificationAttempts + 1;

    if (!integrityValid) {
      await ctx.db.patch(beneficiary._id, {
        status: 'verification_failed',
        verificationAttempts,
        lastVerificationAttemptAt: now,
        updatedAt: now,
      });

      await ctx.db.insert('withdrawalBeneficiaryEvents', {
        beneficiaryId: beneficiary._id,
        userId: user._id,
        actorUserId: user._id,
        event: 'verification_failed',
        reasonCode: 'stored_account_integrity_check_failed',
        provider: 'mock',
        createdAt: now,
      });

      return {
        ok: false as const,
        status: 'verification_failed' as const,
        duplicate: false as const,
      };
    }

    const verificationReference = `mock-beneficiary:${beneficiary._id}`;

    await ctx.db.patch(beneficiary._id, {
      status: 'verified',
      verificationProvider: 'mock',
      verificationMethod: 'synthetic_account_shape',
      verificationReference,
      verificationAttempts,
      lastVerificationAttemptAt: now,
      verifiedAt: now,
      updatedAt: now,
    });

    await ctx.db.insert('withdrawalBeneficiaryEvents', {
      beneficiaryId: beneficiary._id,
      userId: user._id,
      actorUserId: user._id,
      event: 'verification_succeeded',
      reasonCode: 'simulated_verification_only',
      provider: 'mock',
      providerReference: verificationReference,
      createdAt: now,
    });

    return {
      ok: true as const,
      status: 'verified' as const,
      duplicate: false as const,
      verificationMode: 'simulated' as const,
      verificationReference,
    };
  },
});

/**
 * Disable rather than delete: retain an audit trail and prevent accidental
 * reactivation of a beneficiary whose destination details were retired.
 */
export const disable = mutation({
  args: {
    beneficiaryId: v.id('withdrawalBeneficiaries'),
    expectedUpdatedAt: v.number(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    const beneficiary = await ctx.db.get(args.beneficiaryId);

    if (!beneficiary || beneficiary.userId !== user._id) {
      fail('Beneficiary account unavailable.');
    }

    if (beneficiary.status === 'disabled') {
      return {
        ok: true as const,
        duplicate: true as const,
        status: 'disabled' as const,
      };
    }

    if (beneficiary.updatedAt !== args.expectedUpdatedAt) {
      fail('The beneficiary changed. Refresh and try again.');
    }

    const now = Date.now();

    await ctx.db.patch(beneficiary._id, {
      status: 'disabled',
      disabledAt: now,
      updatedAt: now,
    });

    await ctx.db.insert('withdrawalBeneficiaryEvents', {
      beneficiaryId: beneficiary._id,
      userId: user._id,
      actorUserId: user._id,
      event: 'disabled',
      reasonCode: 'investor_disabled',
      createdAt: now,
    });

    return {
      ok: true as const,
      duplicate: false as const,
      status: 'disabled' as const,
    };
  },
});
