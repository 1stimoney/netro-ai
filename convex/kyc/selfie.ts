import {
  query,
  mutation,
  internalMutation,
  type QueryCtx,
  type MutationCtx,
} from '../_generated/server';

import { ConvexError, v } from 'convex/values';

import type { Doc, Id } from '../_generated/dataModel';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { getKycEligibility } from './eligibility';
import { KYC_POLICY } from './policy';

type SelfieCtx = QueryCtx | MutationCtx;

const MAX_BYTES = 3 * 1024 * 1024;
const UPLOAD_COOLDOWN_MS = 5000;

const draftArgs = {
  applicationId: v.id('kycApplications'),
  expectedRevision: v.number(),
  expectedProfileRevision: v.number(),
};

type DraftArgs = {
  applicationId: Id<'kycApplications'>;
  expectedRevision: number;
  expectedProfileRevision: number;
};

function selfiesEnabled() {
  return process.env.KYC_DEV_SELFIE_UPLOADS_ENABLED === 'true';
}

function fail(message: string): never {
  throw new ConvexError(message);
}

async function latestApplication(ctx: SelfieCtx, userId: Id<'users'>) {
  return await ctx.db
    .query('kycApplications')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .order('desc')
    .first();
}

async function findEvidence(
  ctx: SelfieCtx,
  applicationId: Id<'kycApplications'>,
  kind: Doc<'kycDocuments'>['kind'],
) {
  return await ctx.db
    .query('kycDocuments')
    .withIndex('by_application_kind', (q) =>
      q.eq('applicationId', applicationId).eq('kind', kind),
    )
    .unique();
}

// Recalculate the complete evidence requirements.

async function getReadiness(
  ctx: SelfieCtx,
  user: Doc<'users'>,
  application: Doc<'kycApplications'>,
) {
  const { record, summary } = await getKycEligibility(ctx, user, Date.now());

  const snapshotCurrent =
    record !== null &&
    record.revision === application.profileRevision &&
    application.policyVersion === KYC_POLICY.version &&
    application.identitySnapshot.firstName === user.firstName &&
    application.identitySnapshot.lastName === user.lastName &&
    application.identitySnapshot.email === user.email;

  const [front, back, address, selfie] = await Promise.all([
    findEvidence(ctx, application._id, 'identity_front'),
    findEvidence(ctx, application._id, 'identity_back'),
    findEvidence(ctx, application._id, 'proof_of_address'),
    findEvidence(ctx, application._id, 'selfie'),
  ]);

  const documentsComplete =
    Boolean(application.documentType) &&
    Boolean(application.issuingCountry) &&
    front !== null &&
    address !== null &&
    (application.documentType === 'passport' || back !== null);

  return {
    snapshotCurrent,
    eligible: summary.eligible,
    documentsComplete,
    selfie,
  };
}

// Ownership and revision enforcement.

async function requireDraft(ctx: MutationCtx, args: DraftArgs) {
  const { user } = await requireInvestor(ctx);

  const application = await latestApplication(ctx, user._id);

  if (
    !application ||
    application._id !== args.applicationId ||
    application.status !== 'draft'
  ) {
    fail('Verification draft unavailable.');
  }

  if (
    (application.documentRevision ?? 0) !== args.expectedRevision ||
    application.profileRevision !== args.expectedProfileRevision
  ) {
    fail('Your application changed. Review the latest information.');
  }

  return { user, application };
}

// Uploads require current and complete document evidence.

async function requireWritableDraft(ctx: MutationCtx, args: DraftArgs) {
  const result = await requireDraft(ctx, args);

  if (!selfiesEnabled()) {
    fail('Verification selfie uploads are disabled.');
  }

  const readiness = await getReadiness(ctx, result.user, result.application);

  if (!readiness.snapshotCurrent || !readiness.eligible) {
    fail('Your verification draft is no longer current or eligible.');
  }

  if (!readiness.documentsComplete) {
    fail('Save all required identity and address documents first.');
  }

  return {
    ...result,
    previous: readiness.selfie,
  };
}

// Investor-facing selfie status.
// No private file IDs or download URLs are returned.

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) return null;

    const application = await latestApplication(ctx, identity.user._id);

    if (!application) return null;

    const readiness = await getReadiness(ctx, identity.user, application);

    const enabled = selfiesEnabled();

    const canUpload =
      application.status === 'draft' &&
      enabled &&
      readiness.snapshotCurrent &&
      readiness.eligible &&
      readiness.documentsComplete;

    return {
      applicationId: application._id,
      profileRevision: application.profileRevision,
      documentRevision: application.documentRevision ?? 0,

      enabled,
      snapshotCurrent: readiness.snapshotCurrent,
      documentsComplete: readiness.documentsComplete,

      canUpload,
      canRemove: application.status === 'draft',

      selfie: readiness.selfie
        ? {
            id: readiness.selfie._id,
            sizeBytes: readiness.selfie.sizeBytes,
            createdAt: readiness.selfie.createdAt,
          }
        : null,
    };
  },
});

// Reserve an upload before decoding the image.

export const reserveUpload = internalMutation({
  args: draftArgs,

  handler: async (ctx, args) => {
    const { application } = await requireWritableDraft(ctx, args);

    const now = Date.now();

    if (
      now - (application.lastDocumentUploadAttemptAt ?? 0) <
      UPLOAD_COOLDOWN_MS
    ) {
      fail('Please allow five seconds between evidence uploads.');
    }

    await ctx.db.patch(application._id, {
      lastDocumentUploadAttemptAt: now,
    });

    return { ok: true };
  },
});

// Attach only server-processed selfie bytes.

export const commitUpload = internalMutation({
  args: {
    ...draftArgs,
    bytes: v.bytes(),
    sha256: v.string(),
  },

  handler: async (ctx, args) => {
    // Recheck the authenticated session and all eligibility
    // conditions after image processing.

    const { user, application, previous } = await requireWritableDraft(
      ctx,
      args,
    );

    if (
      args.bytes.byteLength === 0 ||
      args.bytes.byteLength > MAX_BYTES ||
      !/^[a-f0-9]{64}$/.test(args.sha256)
    ) {
      fail('The processed selfie is invalid.');
    }

    const now = Date.now();

    const documentRevision = args.expectedRevision + 1;

    const storageId = await ctx.storage.store(
      new Blob([args.bytes], {
        type: 'image/jpeg',
      }),
    );

    const fields = {
      storageId,
      contentType: 'image/jpeg',
      sizeBytes: args.bytes.byteLength,
      sha256: args.sha256,
      createdAt: now,
    };

    if (previous) {
      await ctx.db.patch(previous._id, fields);

      await ctx.storage.delete(previous.storageId);
    } else {
      await ctx.db.insert('kycDocuments', {
        applicationId: application._id,
        kind: 'selfie',
        ...fields,
      });
    }

    await ctx.db.patch(application._id, {
      documentRevision,
      updatedAt: now,
    });

    await ctx.db.insert('kycReviewEvents', {
      applicationId: application._id,
      actorUserId: user._id,

      event: 'document_saved',
      toStatus: 'draft',

      documentKind: 'selfie',
      documentRevision,

      profileRevision: application.profileRevision,

      reasonCode: previous ? 'replaced' : 'created',

      createdAt: now,
    });

    return { ok: true };
  },
});

// Remove the owner's selfie, including from a stale draft.

export const remove = mutation({
  args: draftArgs,

  handler: async (ctx, args) => {
    const { user, application } = await requireDraft(ctx, args);

    const selfie = await findEvidence(ctx, application._id, 'selfie');

    if (!selfie) return { ok: true };

    const now = Date.now();

    const documentRevision = args.expectedRevision + 1;

    await ctx.storage.delete(selfie.storageId);
    await ctx.db.delete(selfie._id);

    await ctx.db.patch(application._id, {
      documentRevision,
      updatedAt: now,
    });

    await ctx.db.insert('kycReviewEvents', {
      applicationId: application._id,
      actorUserId: user._id,

      event: 'document_removed',
      toStatus: 'draft',

      documentKind: 'selfie',
      documentRevision,

      profileRevision: application.profileRevision,

      createdAt: now,
    });

    return { ok: true };
  },
});
