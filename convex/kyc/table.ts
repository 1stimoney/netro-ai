import { defineTable } from 'convex/server';
import { v } from 'convex/values';
import { personalDetailsValidator } from '../profile/table';

export const kycApplicationStatus = v.union(
  v.literal('draft'),
  v.literal('submitted'),
  v.literal('under_review'),
  v.literal('more_information_required'),
  v.literal('approved'),
  v.literal('rejected'),
  v.literal('withdrawn'),
);

export const kycIdentityDocumentType = v.union(
  v.literal('national_id'),
  v.literal('passport'),
  v.literal('drivers_license'),
);

export const kycUploadKind = v.union(
  v.literal('identity_front'),
  v.literal('identity_back'),
  v.literal('proof_of_address'),
);

export const kycDocumentKind = v.union(
  v.literal('identity_front'),
  v.literal('identity_back'),
  v.literal('selfie'),
  v.literal('proof_of_address'),
);

export const kycIdentitySnapshot = v.object({
  firstName: v.string(),
  lastName: v.string(),
  email: v.string(),
  details: personalDetailsValidator,
});

export const kycApplicationsTable = defineTable({
  userId: v.id('users'),
  status: kycApplicationStatus,

  identitySnapshot: kycIdentitySnapshot,
  profileRevision: v.number(),
  policyVersion: v.number(),

  // Identity document configuration.
  documentType: v.optional(kycIdentityDocumentType),
  issuingCountry: v.optional(v.string()),

  // Evidence concurrency and upload control.
  documentRevision: v.optional(v.number()),
  lastDocumentUploadAttemptAt: v.optional(v.number()),

  createdAt: v.number(),
  updatedAt: v.number(),

  submittedAt: v.optional(v.number()),
  reviewedAt: v.optional(v.number()),
  reviewedBy: v.optional(v.id('users')),
  reviewReason: v.optional(v.string()),
})
  .index('by_user', ['userId'])
  .index('by_user_status', ['userId', 'status'])
  .index('by_status', ['status']);

export const kycDocumentsTable = defineTable({
  applicationId: v.id('kycApplications'),
  kind: kycDocumentKind,

  storageId: v.id('_storage'),
  contentType: v.string(),
  sizeBytes: v.number(),
  sha256: v.string(),

  createdAt: v.number(),
})
  .index('by_application', ['applicationId'])
  .index('by_application_kind', ['applicationId', 'kind']);

export const kycReviewEventsTable = defineTable({
  applicationId: v.id('kycApplications'),
  actorUserId: v.id('users'),

  event: v.union(
    v.literal('draft_created'),
    v.literal('draft_refreshed'),
    v.literal('status_changed'),
    v.literal('document_configuration_changed'),
    v.literal('document_saved'),
    v.literal('document_removed'),
  ),

  fromStatus: v.optional(kycApplicationStatus),
  toStatus: kycApplicationStatus,

  profileRevision: v.number(),
  previousProfileRevision: v.optional(v.number()),

  documentKind: v.optional(kycDocumentKind),
  documentRevision: v.optional(v.number()),

  reasonCode: v.optional(v.string()),
  createdAt: v.number(),
}).index('by_application', ['applicationId'])
  .index('by_created_at', ['createdAt']);
