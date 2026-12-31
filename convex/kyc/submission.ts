import { query, mutation, type QueryCtx } from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';
import { ConvexError, v } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { recordKycSubmissionNotification } from '../notifications/events';
import { getKycEligibility } from './eligibility';
import { KYC_POLICY } from './policy';

type EvidenceKind = Doc<'kycDocuments'>['kind'];

const MAX_BYTES = 3 * 1024 * 1024;
const ACKNOWLEDGEMENT_VERSION = 'synthetic-submission-v1';

function submissionEnabled() {
  return process.env.KYC_DEV_SUBMISSION_ENABLED === 'true';
}

function fail(message: string): never {
  throw new ConvexError(message);
}

async function latestApplication(ctx: QueryCtx, userId: Id<'users'>) {
  return await ctx.db
    .query('kycApplications')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .order('desc')
    .first();
}

function normalizeSha256(value: string): string | null {
  // Standard hexadecimal SHA-256.
  if (/^[a-fA-F0-9]{64}$/.test(value)) {
    return value.toLowerCase();
  }

  // Support Base64 and Base64URL without changing case.
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');

  if (!/^[A-Za-z0-9+/]{43}=?$/.test(base64)) {
    return null;
  }

  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  const bytes: number[] = [];

  let buffer = 0;
  let bits = 0;

  for (const char of base64.replace(/=$/, '')) {
    buffer = (buffer << 6) | alphabet.indexOf(char);
    bits += 6;

    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 255);
      buffer &= (1 << bits) - 1;
    }
  }

  if (bytes.length !== 32 || buffer !== 0) {
    return null;
  }

  return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function inspectEvidence(
  ctx: QueryCtx,
  applicationId: Id<'kycApplications'>,
  kind: EvidenceKind,
) {
  const document = await ctx.db
    .query('kycDocuments')
    .withIndex('by_application_kind', (q) =>
      q.eq('applicationId', applicationId).eq('kind', kind),
    )
    .unique();

  if (!document) {
    return {
      kind,
      saved: false,
      valid: false,
      reason: 'Image not uploaded',
    };
  }

  const invalid = (reason: string) => ({
    kind,
    saved: true,
    valid: false,
    reason,
  });

  const metadata = await ctx.db.system.get('_storage', document.storageId);

  if (!metadata) {
    return invalid('Storage file missing');
  }

  if (document.contentType !== 'image/jpeg') {
    return invalid('Invalid recorded image format');
  }

  const storageContentType = metadata.contentType
    ?.split(';')[0]
    .trim()
    .toLowerCase();

  if (
    storageContentType &&
    storageContentType !== 'image/jpeg' &&
    storageContentType !== 'application/octet-stream'
  ) {
    return invalid('Storage format mismatch');
  }

  if (
    !Number.isInteger(document.sizeBytes) ||
    document.sizeBytes <= 0 ||
    document.sizeBytes > MAX_BYTES
  ) {
    return invalid('Invalid recorded file size');
  }

  if (metadata.size !== document.sizeBytes) {
    return invalid('Storage file size mismatch');
  }

  // Normalize both checksum representations.

  const recordedHash = normalizeSha256(document.sha256);
  const storageHash = normalizeSha256(metadata.sha256);

  if (!recordedHash) {
    return invalid(
      `Invalid recorded checksum (${document.sha256.length} characters)`,
    );
  }

  if (!storageHash) {
    return invalid(
      `Invalid storage checksum (${metadata.sha256.length} characters)`,
    );
  }

  // Maintain strict file integrity validation.

  if (recordedHash !== storageHash) {
    return invalid('File checksum mismatch');
  }

  return {
    kind,
    saved: true,
    valid: true,
    reason: null,
  };
}

async function assessApplication(
  ctx: QueryCtx,
  user: Doc<'users'>,
  application: Doc<'kycApplications'>,
  now: number,
) {
  const { record, summary } = await getKycEligibility(ctx, user, now);

  const snapshotCurrent =
    record !== null &&
    record.revision === application.profileRevision &&
    application.policyVersion === KYC_POLICY.version &&
    application.identitySnapshot.firstName === user.firstName &&
    application.identitySnapshot.lastName === user.lastName &&
    application.identitySnapshot.email === user.email;

  const configurationComplete =
    Boolean(application.documentType) &&
    Boolean(application.issuingCountry?.trim());

  const requiredKinds: EvidenceKind[] = [
    'identity_front',
    'proof_of_address',
    'selfie',
  ];

  if (application.documentType !== 'passport') {
    requiredKinds.splice(1, 0, 'identity_back');
  }

  const evidence = await Promise.all(
    requiredKinds.map((kind) => inspectEvidence(ctx, application._id, kind)),
  );

  const documentsComplete =
    configurationComplete &&
    evidence
      .filter((item) => item.kind !== 'selfie')
      .every((item) => item.valid);

  const selfieComplete = evidence.some(
    (item) => item.kind === 'selfie' && item.valid,
  );

  const ready =
    submissionEnabled() &&
    application.status === 'draft' &&
    summary.eligible &&
    snapshotCurrent &&
    documentsComplete &&
    selfieComplete;

  return {
    eligible: summary.eligible,
    snapshotCurrent,
    configurationComplete,
    documentsComplete,
    selfieComplete,
    evidence,
    ready,
  };
}

// Read the authenticated investor's submission review.

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) return null;

    const application = await latestApplication(ctx, identity.user._id);

    if (!application) return null;

    const assessment = await assessApplication(
      ctx,
      identity.user,
      application,
      Date.now(),
    );

    return {
      applicationId: application._id,
      status: application.status,

      profileRevision: application.profileRevision,
      documentRevision: application.documentRevision ?? 0,

      createdAt: application.createdAt,
      updatedAt: application.updatedAt,
      submittedAt: application.submittedAt ?? null,
      reviewedAt: application.reviewedAt ?? null,

      documentType: application.documentType ?? null,
      issuingCountry: application.issuingCountry ?? null,

      // Private review data for this authenticated owner only.
      identitySnapshot: application.identitySnapshot,

      enabled: submissionEnabled(),

      ...assessment,
    };
  },
});

// Submit the investor's own verification application.

export const submit = mutation({
  args: {
    applicationId: v.id('kycApplications'),
    expectedProfileRevision: v.number(),
    expectedDocumentRevision: v.number(),

    // Explicit development acknowledgement.
    syntheticAcknowledged: v.literal(true),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    const application = await latestApplication(ctx, user._id);

    if (!application || application._id !== args.applicationId) {
      fail('Verification application unavailable.');
    }

    if (
      application.profileRevision !== args.expectedProfileRevision ||
      (application.documentRevision ?? 0) !== args.expectedDocumentRevision
    ) {
      fail('Your application changed. Review the latest information.');
    }

    // Safe retry of an already successful submission.
    if (
      application.status === 'submitted' &&
      application.submittedAt !== undefined
    ) {
      return {
        ok: true,
        outcome: 'already_submitted',
        submittedAt: application.submittedAt,
      } as const;
    }

    if (application.status !== 'draft') {
      fail('This application cannot be submitted again.');
    }

    if (!submissionEnabled()) {
      fail('Application submission is currently disabled.');
    }

    const now = Date.now();

    const assessment = await assessApplication(ctx, user, application, now);

    if (!assessment.eligible) {
      fail('The preliminary verification requirements are not satisfied.');
    }

    if (!assessment.snapshotCurrent) {
      fail(
        'Your personal information changed. Update your verification draft.',
      );
    }

    if (!assessment.documentsComplete) {
      fail('Required identity or address evidence is missing or invalid.');
    }

    if (!assessment.selfieComplete) {
      fail('A valid verification selfie is required.');
    }

    if (!assessment.ready) {
      fail('Your application is not ready for submission.');
    }

    // Lock the application against ordinary draft modifications.

    await ctx.db.patch(application._id, {
      status: 'submitted',
      submittedAt: now,
      updatedAt: now,
    });

    // Record the submitted profile and evidence revisions.

    await ctx.db.insert('kycReviewEvents', {
      applicationId: application._id,
      actorUserId: user._id,

      event: 'status_changed',
      fromStatus: 'draft',
      toStatus: 'submitted',

      profileRevision: application.profileRevision,
      documentRevision: application.documentRevision ?? 0,

      reasonCode: ACKNOWLEDGEMENT_VERSION,
      createdAt: now,
    });

    // Create the notification in the same transaction.

    await recordKycSubmissionNotification(ctx, user._id, application._id, now);

    return {
      ok: true,
      outcome: 'submitted',
      submittedAt: now,
    } as const;
  },
});
