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

import { normalizeText } from '../profile/validation';
import { getKycEligibility } from './eligibility';
import { KYC_POLICY } from './policy';

import { kycIdentityDocumentType, kycUploadKind } from './table';

type DocumentCtx = QueryCtx | MutationCtx;

type UploadKind = 'identity_front' | 'identity_back' | 'proof_of_address';

export const MAX_DOCUMENT_BYTES = 3 * 1024 * 1024;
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

function uploadsEnabled() {
  return process.env.KYC_DEV_DOCUMENT_UPLOADS_ENABLED === 'true';
}

function fail(message: string): never {
  throw new ConvexError(message);
}

async function latestApplication(ctx: DocumentCtx, userId: Id<'users'>) {
  return await ctx.db
    .query('kycApplications')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .order('desc')
    .first();
}

async function findDocument(
  ctx: DocumentCtx,
  applicationId: Id<'kycApplications'>,
  kind: UploadKind,
) {
  return await ctx.db
    .query('kycDocuments')
    .withIndex('by_application_kind', (q) =>
      q.eq('applicationId', applicationId).eq('kind', kind),
    )
    .unique();
}

async function checkSnapshot(
  ctx: DocumentCtx,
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

  return {
    snapshotCurrent,
    eligible: summary.eligible,
  };
}

// Require the investor's own latest draft.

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

// New evidence requires an eligible, current draft.

async function requireWritableDraft(ctx: MutationCtx, args: DraftArgs) {
  const result = await requireDraft(ctx, args);

  if (!uploadsEnabled()) {
    fail('Document uploads are disabled.');
  }

  const snapshot = await checkSnapshot(ctx, result.user, result.application);

  if (!snapshot.snapshotCurrent || !snapshot.eligible) {
    fail('Update your verification draft before uploading evidence.');
  }

  return result;
}

function checkDocumentKind(
  application: Doc<'kycApplications'>,
  kind: UploadKind,
) {
  if (!application.documentType || !application.issuingCountry) {
    fail('Save the document type and issuing country first.');
  }

  if (application.documentType === 'passport' && kind === 'identity_back') {
    fail('A passport requires only its identity information page.');
  }
}

// Investor-facing evidence summary.
// Never expose storage IDs or direct file URLs.

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;

    const application = await latestApplication(ctx, identity.user._id);

    if (!application) return null;

    const snapshot = await checkSnapshot(ctx, identity.user, application);

    const kinds = [
      'identity_front',
      'identity_back',
      'proof_of_address',
    ] as const;

    const documents: Array<{
      id: Id<'kycDocuments'>;
      kind: UploadKind;
      sizeBytes: number;
      createdAt: number;
    }> = [];

    for (const kind of kinds) {
      const document = await findDocument(ctx, application._id, kind);

      if (document) {
        documents.push({
          id: document._id,
          kind,
          sizeBytes: document.sizeBytes,
          createdAt: document.createdAt,
        });
      }
    }

    const has = (kind: UploadKind) =>
      documents.some((document) => document.kind === kind);

    const documentType = application.documentType ?? null;

    const identityComplete =
      documentType !== null &&
      Boolean(application.issuingCountry) &&
      has('identity_front') &&
      (documentType === 'passport' || has('identity_back'));

    const addressComplete = has('proof_of_address');

    const canUpload =
      application.status === 'draft' &&
      uploadsEnabled() &&
      snapshot.eligible &&
      snapshot.snapshotCurrent;

    return {
      applicationId: application._id,
      profileRevision: application.profileRevision,
      documentRevision: application.documentRevision ?? 0,

      documentType,
      issuingCountry: application.issuingCountry ?? '',

      snapshotCurrent: snapshot.snapshotCurrent,
      uploadsEnabled: uploadsEnabled(),

      canUpload,
      canRemove: application.status === 'draft',

      identityComplete,
      addressComplete,
      documentsComplete: identityComplete && addressComplete,

      identityTypeLocked: has('identity_front') || has('identity_back'),

      documents,
    };
  },
});

// Select document type and issuing country.

export const configure = mutation({
  args: {
    ...draftArgs,
    documentType: kycIdentityDocumentType,
    issuingCountry: v.string(),
  },

  handler: async (ctx, args) => {
    const { user, application } = await requireWritableDraft(ctx, args);

    const issuingCountry = normalizeText(args.issuingCountry, 100);

    if (!issuingCountry) {
      fail('Enter a valid issuing country.');
    }

    const unchanged =
      application.documentType === args.documentType &&
      application.issuingCountry === issuingCountry;

    if (unchanged) return { ok: true };

    const front = await findDocument(ctx, application._id, 'identity_front');

    const back = await findDocument(ctx, application._id, 'identity_back');

    if (front || back) {
      fail(
        'Remove the existing identity images before changing the document configuration.',
      );
    }

    const now = Date.now();
    const documentRevision = args.expectedRevision + 1;

    await ctx.db.patch(application._id, {
      documentType: args.documentType,
      issuingCountry,
      documentRevision,
      updatedAt: now,
    });

    await ctx.db.insert('kycReviewEvents', {
      applicationId: application._id,
      actorUserId: user._id,
      event: 'document_configuration_changed',
      toStatus: 'draft',
      profileRevision: application.profileRevision,
      documentRevision,
      createdAt: now,
    });

    return { ok: true };
  },
});

// Reserve an authorized upload attempt before decoding.

export const reserveUpload = internalMutation({
  args: {
    ...draftArgs,
    kind: kycUploadKind,
  },

  handler: async (ctx, args) => {
    const { application } = await requireWritableDraft(ctx, args);

    checkDocumentKind(application, args.kind);

    const now = Date.now();

    if (
      now - (application.lastDocumentUploadAttemptAt ?? 0) <
      UPLOAD_COOLDOWN_MS
    ) {
      fail('Please allow five seconds between upload attempts.');
    }

    await ctx.db.patch(application._id, {
      lastDocumentUploadAttemptAt: now,
    });

    return { ok: true };
  },
});

// Only the server-side image processor can call this.

export const commitUpload = internalMutation({
  args: {
    ...draftArgs,
    kind: kycUploadKind,
    bytes: v.bytes(),
    sha256: v.string(),
  },

  handler: async (ctx, args) => {
    // Recheck authorization after image processing.
    const { user, application } = await requireWritableDraft(ctx, args);

    checkDocumentKind(application, args.kind);

    if (
      args.bytes.byteLength === 0 ||
      args.bytes.byteLength > MAX_DOCUMENT_BYTES ||
      !/^[a-f0-9]{64}$/.test(args.sha256)
    ) {
      fail('The processed document is invalid.');
    }

    const previous = await findDocument(ctx, application._id, args.kind);

    const now = Date.now();
    const documentRevision = args.expectedRevision + 1;

    const storageId = await ctx.storage.store(
      new Blob([args.bytes], { type: 'image/jpeg' }),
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
        kind: args.kind,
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
      documentKind: args.kind,
      documentRevision,
      profileRevision: application.profileRevision,
      reasonCode: previous ? 'replaced' : 'created',
      createdAt: now,
    });

    return { ok: true };
  },
});

// Remove evidence from the investor's own draft.
// Removal is allowed even when the snapshot is stale.

export const remove = mutation({
  args: {
    ...draftArgs,
    kind: kycUploadKind,
  },

  handler: async (ctx, args) => {
    const { user, application } = await requireDraft(ctx, args);

    const document = await findDocument(ctx, application._id, args.kind);

    if (!document) return { ok: true };

    const now = Date.now();
    const documentRevision = args.expectedRevision + 1;

    await ctx.storage.delete(document.storageId);
    await ctx.db.delete(document._id);

    await ctx.db.patch(application._id, {
      documentRevision,
      updatedAt: now,
    });

    await ctx.db.insert('kycReviewEvents', {
      applicationId: application._id,
      actorUserId: user._id,
      event: 'document_removed',
      toStatus: 'draft',
      documentKind: args.kind,
      documentRevision,
      profileRevision: application.profileRevision,
      createdAt: now,
    });

    return { ok: true };
  },
});
