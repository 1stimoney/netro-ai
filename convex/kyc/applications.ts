import {
  query,
  mutation,
  type QueryCtx,
  type MutationCtx,
} from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { v } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { getKycEligibility } from './eligibility';
import { KYC_POLICY } from './policy';

type ApplicationCtx = QueryCtx | MutationCtx;

// Retrieve the latest application for one investor.

async function getLatestApplication(ctx: ApplicationCtx, userId: Id<'users'>) {
  return await ctx.db
    .query('kycApplications')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .order('desc')
    .first();
}

// Determine whether an existing application
// still corresponds to the current identity record.

function snapshotMatches(
  application: Doc<'kycApplications'>,
  user: Doc<'users'>,
  record: Doc<'personalDetails'> | null,
) {
  if (!record) return false;

  return (
    application.profileRevision === record.revision &&
    application.policyVersion === KYC_POLICY.version &&
    application.identitySnapshot.firstName === user.firstName &&
    application.identitySnapshot.lastName === user.lastName &&
    application.identitySnapshot.email === user.email
  );
}

// Authenticated verification status.

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const { user } = identity;

    const { record, summary } = await getKycEligibility(ctx, user, Date.now());

    const application = await getLatestApplication(ctx, user._id);

    const snapshotCurrent = application
      ? snapshotMatches(application, user, record)
      : null;

    // Never refresh an identity snapshot while
    // existing documents remain attached.

    const hasEvidence = application
      ? (await ctx.db
          .query('kycDocuments')
          .withIndex('by_application', (q) =>
            q.eq('applicationId', application._id),
          )
          .first()) !== null
      : false;

    const canPrepareDraft =
      summary.eligible &&
      (application === null ||
        (application.status === 'draft' &&
          snapshotCurrent === false &&
          !hasEvidence));

    return {
      eligibility: summary,

      profileRevision: record?.revision ?? 0,

      status: application?.status ?? 'not_started',

      snapshotCurrent,
      hasEvidence,
      canPrepareDraft,

      application: application
        ? {
            id: application._id,
            createdAt: application.createdAt,
            updatedAt: application.updatedAt,
          }
        : null,
    };
  },
});

// Create or safely refresh a verification draft.

export const prepareDraft = mutation({
  args: {
    expectedRevision: v.number(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    const now = Date.now();

    // Re-evaluate all eligibility rules on the server.
    // Never rely on a frontend eligibility result.

    const { record, summary } = await getKycEligibility(ctx, user, now);

    if (!summary.enabled) {
      return {
        ok: false,
        reason: 'service_unavailable',
      } as const;
    }

    if (!summary.eligible || !record || !user.firstName || !user.lastName) {
      return {
        ok: false,
        reason: 'not_eligible',
      } as const;
    }

    if (args.expectedRevision !== record.revision) {
      return {
        ok: false,
        reason: 'profile_changed',
      } as const;
    }

    const existing = await getLatestApplication(ctx, user._id);

    const identitySnapshot = {
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      details: record.details,
    };

    // An application already exists.

    if (existing) {
      if (existing.status !== 'draft') {
        return {
          ok: false,
          reason: 'application_locked',
        } as const;
      }

      // Idempotent request:
      // return the existing up-to-date draft.

      if (snapshotMatches(existing, user, record)) {
        return {
          ok: true,
          applicationId: existing._id,
          outcome: 'existing',
        } as const;
      }

      const evidence = await ctx.db
        .query('kycDocuments')
        .withIndex('by_application', (q) => q.eq('applicationId', existing._id))
        .first();

      if (evidence) {
        return {
          ok: false,
          reason: 'application_has_evidence',
        } as const;
      }

      // Only an empty draft may be refreshed.

      await ctx.db.patch(existing._id, {
        identitySnapshot,

        profileRevision: record.revision,

        policyVersion: KYC_POLICY.version,

        updatedAt: now,
      });

      await ctx.db.insert('kycReviewEvents', {
        applicationId: existing._id,

        actorUserId: user._id,

        event: 'draft_refreshed',

        fromStatus: 'draft',
        toStatus: 'draft',

        previousProfileRevision: existing.profileRevision,

        profileRevision: record.revision,

        createdAt: now,
      });

      return {
        ok: true,
        applicationId: existing._id,
        outcome: 'refreshed',
      } as const;
    }

    // Create the investor's initial verification draft.

    const applicationId = await ctx.db.insert('kycApplications', {
      userId: user._id,

      status: 'draft',

      identitySnapshot,

      profileRevision: record.revision,

      policyVersion: KYC_POLICY.version,

      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert('kycReviewEvents', {
      applicationId,

      actorUserId: user._id,

      event: 'draft_created',

      toStatus: 'draft',

      profileRevision: record.revision,

      createdAt: now,
    });

    return {
      ok: true,
      applicationId,
      outcome: 'created',
    } as const;
  },
});
