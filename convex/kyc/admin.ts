import {
  query,
  mutation,
  internalQuery,
  type QueryCtx,
  type MutationCtx,
} from '../_generated/server';

import type { Doc } from '../_generated/dataModel';

import { ConvexError, v } from 'convex/values';

import { getAdminIdentity, requireAdmin } from '../auth/identity';
import { recordKycReviewNotification } from '../notifications/events';

import { getKycEligibility } from './eligibility';
import { KYC_POLICY } from './policy';
import { normalizeSha256 } from './checksum';
import {
  getKycReviewTransition,
  type KycReviewAction,
} from './review_policy';

type KycAdminCtx = QueryCtx | MutationCtx;
type KycDocumentKind = Doc<'kycDocuments'>['kind'];

const MAX_DOCUMENT_BYTES = 3 * 1024 * 1024;
const ADMIN_QUEUE_LIMIT = 100;
const ADMIN_EVENT_LIMIT = 40;

const reviewQueueStatus = v.union(
  v.literal('submitted'),
  v.literal('under_review'),
  v.literal('more_information_required'),
  v.literal('approved'),
  v.literal('rejected'),
);

const reviewQueueStatuses = [
  'submitted',
  'under_review',
  'more_information_required',
  'approved',
  'rejected',
] as const;

function fail(message: string): never {
  throw new ConvexError(message);
}

function isSnapshotCurrent(
  application: Doc<'kycApplications'>,
  user: Doc<'users'>,
  profile: Doc<'personalDetails'> | null,
) {
  return (
    profile !== null &&
    application.profileRevision === profile.revision &&
    application.policyVersion === KYC_POLICY.version &&
    application.identitySnapshot.firstName === user.firstName &&
    application.identitySnapshot.lastName === user.lastName &&
    application.identitySnapshot.email === user.email
  );
}

function requiredEvidenceKinds(
  documentType: Doc<'kycApplications'>['documentType'],
): KycDocumentKind[] {
  if (documentType === 'passport') {
    return ['identity_front', 'proof_of_address', 'selfie'];
  }

  return [
    'identity_front',
    'identity_back',
    'proof_of_address',
    'selfie',
  ];
}

async function inspectStoredDocument(
  ctx: KycAdminCtx,
  document: Doc<'kycDocuments'>,
) {
  const metadata = await ctx.db.system.get('_storage', document.storageId);

  if (!metadata) {
    return { valid: false, reason: 'Storage file is missing.' };
  }

  if (document.contentType !== 'image/jpeg') {
    return { valid: false, reason: 'Recorded file format is invalid.' };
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
    return { valid: false, reason: 'Stored file format does not match.' };
  }

  if (
    !Number.isInteger(document.sizeBytes) ||
    document.sizeBytes <= 0 ||
    document.sizeBytes > MAX_DOCUMENT_BYTES
  ) {
    return { valid: false, reason: 'Recorded file size is invalid.' };
  }

  if (metadata.size !== document.sizeBytes) {
    return { valid: false, reason: 'Stored file size does not match.' };
  }

  const recordedHash = normalizeSha256(document.sha256);
  const storageHash = normalizeSha256(metadata.sha256);

  if (!recordedHash || !storageHash) {
    return { valid: false, reason: 'File checksum is invalid.' };
  }

  if (recordedHash !== storageHash) {
    return { valid: false, reason: 'File checksum does not match storage.' };
  }

  return { valid: true, reason: null };
}

async function inspectRequiredEvidence(
  ctx: KycAdminCtx,
  application: Doc<'kycApplications'>,
) {
  const documents = await ctx.db
    .query('kycDocuments')
    .withIndex('by_application', (q) =>
      q.eq('applicationId', application._id),
    )
    .collect();

  const requiredKinds = requiredEvidenceKinds(application.documentType);

  const evidence = await Promise.all(
    requiredKinds.map(async (kind) => {
      const document = documents.find((item) => item.kind === kind);

      if (!document) {
        return { kind, valid: false, reason: 'Required evidence is missing.' };
      }

      const inspection = await inspectStoredDocument(ctx, document);

      return { kind, ...inspection };
    }),
  );

  return {
    documents,
    evidence,
    complete:
      Boolean(application.documentType) &&
      Boolean(application.issuingCountry?.trim()) &&
      evidence.every((item) => item.valid),
  };
}

/**
 * Admin-only queue. It deliberately returns only applicant name and email.
 * Full identity details and temporary evidence URLs are available only from
 * the separately authorized detail query.
 */
export const adminList = query({
  args: {
    status: v.optional(v.union(v.literal('all'), reviewQueueStatus)),
  },

  handler: async (ctx, args) => {
    const identity = await getAdminIdentity(ctx);
    if (!identity) return null;

    const selectedStatus = args.status ?? 'all';
    const statuses =
      selectedStatus === 'all' ? reviewQueueStatuses : [selectedStatus];

    const groups = await Promise.all(
      statuses.map((status) =>
        ctx.db
          .query('kycApplications')
          .withIndex('by_status', (q) => q.eq('status', status))
          .order('desc')
          .take(ADMIN_QUEUE_LIMIT),
      ),
    );

    const records = groups
      .flat()
      .sort(
        (left, right) =>
          right.updatedAt - left.updatedAt,
      )
      .slice(0, ADMIN_QUEUE_LIMIT);

    const applications = await Promise.all(
      records.map(async (application) => {
        const applicant = await ctx.db.get(application.userId);

        return {
          id: application._id,
          status: application.status,
          createdAt: application.createdAt,
          updatedAt: application.updatedAt,
          submittedAt: application.submittedAt ?? null,
          reviewedAt: application.reviewedAt ?? null,
          reviewReason: application.reviewReason ?? null,
          applicant: applicant
            ? {
                id: applicant._id,
                firstName: applicant.firstName ?? null,
                lastName: applicant.lastName ?? null,
                email: applicant.email,
                accountStatus: applicant.status,
              }
            : null,
        };
      }),
    );

    return {
      applications,
      checkedAt: Date.now(),
    };
  },
});

/**
 * Authorize a private KYC evidence read. The storage ID is returned only to
 * an internal action after checking the current administrator session.
 */
export const authorizeDocumentRead = internalQuery({
  args: {
    applicationId: v.id('kycApplications'),
    documentId: v.id('kycDocuments'),
  },

  handler: async (ctx, args) => {
    const identity = await getAdminIdentity(ctx);
    if (!identity) return null;

    const application = await ctx.db.get(args.applicationId);

    if (
      !application ||
      application.status === 'draft' ||
      application.status === 'withdrawn'
    ) {
      return null;
    }

    const document = await ctx.db.get(args.documentId);

    if (!document || document.applicationId !== application._id) {
      return null;
    }

    return {
      storageId: document.storageId,
      contentType: document.contentType,
      sizeBytes: document.sizeBytes,
    };
  },
});

/** Return sensitive identity data and evidence metadata to admins only. */
export const adminDetail = query({
  args: {
    applicationId: v.id('kycApplications'),
  },

  handler: async (ctx, args) => {
    const identity = await getAdminIdentity(ctx);
    if (!identity) return null;

    const application = await ctx.db.get(args.applicationId);
    if (
      !application ||
      application.status === 'draft' ||
      application.status === 'withdrawn'
    ) {
      return null;
    }

    const applicant = await ctx.db.get(application.userId);
    if (!applicant) return null;

    const now = Date.now();
    const { record, summary } = await getKycEligibility(
      ctx,
      applicant,
      now,
    );

    const snapshotCurrent = isSnapshotCurrent(
      application,
      applicant,
      record,
    );

    const inspection = await inspectRequiredEvidence(ctx, application);

    const documents = await Promise.all(
      inspection.documents.map(async (document) => {
        const inspected = await inspectStoredDocument(ctx, document);

        return {
          id: document._id,
          kind: document.kind,
          contentType: document.contentType,
          sizeBytes: document.sizeBytes,
          createdAt: document.createdAt,
          valid: inspected.valid,
          reason: inspected.reason,
        };
      }),
    );

    const blockers: string[] = [];

    if (applicant.status !== 'active' || applicant.role !== 'investor') {
      blockers.push('The applicant account is not an active investor account.');
    }

    if (!summary.eligible) {
      blockers.push('The applicant no longer satisfies the preliminary KYC eligibility checks.');
    }

    if (!snapshotCurrent) {
      blockers.push('The submitted identity snapshot no longer matches the current profile.');
    }

    if (!inspection.complete) {
      blockers.push('One or more required identity documents or checks are incomplete.');
    }

    const events = await ctx.db
      .query('kycReviewEvents')
      .withIndex('by_application', (q) =>
        q.eq('applicationId', application._id),
      )
      .order('desc')
      .take(ADMIN_EVENT_LIMIT);

    const history = await Promise.all(
      events.map(async (event) => {
        const actor = await ctx.db.get(event.actorUserId);

        return {
          id: event._id,
          event: event.event,
          fromStatus: event.fromStatus ?? null,
          toStatus: event.toStatus,
          reasonCode: event.reasonCode ?? null,
          createdAt: event.createdAt,
          actor: actor
            ? {
                name:
                  [actor.firstName, actor.lastName]
                    .filter(Boolean)
                    .join(' ') || actor.email,
                email: actor.email,
              }
            : null,
        };
      }),
    );

    return {
      id: application._id,
      status: application.status,
      createdAt: application.createdAt,
      updatedAt: application.updatedAt,
      submittedAt: application.submittedAt ?? null,
      reviewedAt: application.reviewedAt ?? null,
      reviewReason: application.reviewReason ?? null,
      profileRevision: application.profileRevision,
      documentRevision: application.documentRevision ?? 0,
      documentType: application.documentType ?? null,
      issuingCountry: application.issuingCountry ?? null,
      identitySnapshot: application.identitySnapshot,
      applicant: {
        id: applicant._id,
        email: applicant.email,
        firstName: applicant.firstName ?? null,
        lastName: applicant.lastName ?? null,
        accountStatus: applicant.status,
        emailVerified: applicant.emailVerifiedAt > 0,
        createdAt: applicant.createdAt,
      },
      eligibility: summary,
      snapshotCurrent,
      evidenceComplete: inspection.complete,
      canApprove:
        application.status === 'under_review' && blockers.length === 0,
      blockers,
      documents,
      history,
    };
  },
});

/** Explicit, concurrency-checked and audited KYC administrator review. */
export const adminReview = mutation({
  args: {
    applicationId: v.id('kycApplications'),
    expectedUpdatedAt: v.number(),
    action: v.union(
      v.literal('start_review'),
      v.literal('approve'),
      v.literal('reject'),
    ),
    reason: v.optional(v.string()),
  },

  handler: async (ctx, args) => {
    const { user: admin } = await requireAdmin(ctx);

    const application = await ctx.db.get(args.applicationId);
    if (!application) {
      fail('Verification application unavailable.');
    }

    if (application.updatedAt !== args.expectedUpdatedAt) {
      fail('This application changed. Refresh the review before continuing.');
    }

    let toStatus: ReturnType<typeof getKycReviewTransition>;

    try {
      toStatus = getKycReviewTransition(
        application.status,
        args.action as KycReviewAction,
      );
    } catch {
      fail(
        `This application cannot be ${args.action.replaceAll('_', ' ')} from its current status.`,
      );
    }

    const reason = args.reason?.trim() ?? '';

    if (reason.length > 1000) {
      fail('Review feedback must be 1,000 characters or fewer.');
    }

    if (args.action === 'reject' && !reason) {
      fail('Enter a reason before rejecting the application.');
    }

    const now = Date.now();

    if (args.action === 'approve') {
      const applicant = await ctx.db.get(application.userId);

      if (
        !applicant ||
        applicant.status !== 'active' ||
        applicant.role !== 'investor'
      ) {
        fail('Only an active investor account can be approved.');
      }

      const { record, summary } = await getKycEligibility(
        ctx,
        applicant,
        now,
      );

      if (!summary.eligible) {
        fail('The applicant does not currently satisfy the KYC eligibility policy.');
      }

      if (!isSnapshotCurrent(application, applicant, record)) {
        fail('The submitted identity snapshot no longer matches the current profile.');
      }

      const evidence = await inspectRequiredEvidence(ctx, application);

      if (!evidence.complete) {
        const invalid = evidence.evidence
          .filter((item) => !item.valid)
          .map((item) => item.kind.replaceAll('_', ' '))
          .join(', ');

        fail(`Required KYC evidence is missing or invalid: ${invalid}.`);
      }
    }

    await ctx.db.patch(application._id, {
      status: toStatus,
      reviewedBy: admin._id,
      reviewedAt: now,
      reviewReason: args.action === 'reject' ? reason : undefined,
      updatedAt: now,
    });

    await ctx.db.insert('kycReviewEvents', {
      applicationId: application._id,
      actorUserId: admin._id,
      event: 'status_changed',
      fromStatus: application.status,
      toStatus,
      profileRevision: application.profileRevision,
      documentRevision: application.documentRevision ?? 0,
      reasonCode:
        args.action === 'start_review'
          ? 'admin_review_started'
          : args.action === 'approve'
            ? 'admin_approved'
            : 'admin_rejected',
      createdAt: now,
    });

    await recordKycReviewNotification(
      ctx,
      application.userId,
      application._id,
      toStatus,
      args.action === 'reject' ? reason : undefined,
      now,
    );

    return {
      ok: true as const,
      applicationId: application._id,
      status: toStatus,
      reviewedAt: now,
    };
  },
});
