/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import { api, internal } from '../convex/_generated/api';

import type { Doc, Id } from '../convex/_generated/dataModel';

import { createSession } from '../convex/auth/sessions';

const modules = import.meta.glob([
  '../convex/**/*.{ts,js}',
  '!../convex/**/*.d.ts',
]);

const ISSUER = 'https://netro-test.example.invalid';

function createTest() {
  return convexTest(schema, modules);
}

type TestContext = ReturnType<typeof createTest>;

const details: Doc<'personalDetails'>['details'] = {
  dateOfBirth: '1995-06-15',
  gender: null,
  country: 'Nigeria',
  addressLine1: '10 Synthetic Test Street',
  addressLine2: '',
  city: 'Test City',
  region: '',
  postalCode: '',
};

beforeEach(() => {
  vi.stubEnv('CONVEX_SITE_URL', ISSUER);
  vi.stubEnv('AUTH_SESSION_PREVIEW_ENABLED', 'true');
  vi.stubEnv('AUTH_REGISTRATION_MODE', 'multi_user_dev');

  vi.stubEnv('KYC_DEV_ENABLED', 'true');
  vi.stubEnv('KYC_DEV_ALLOWED_COUNTRIES', 'Nigeria');

  vi.stubEnv('KYC_DEV_DOCUMENT_UPLOADS_ENABLED', 'true');

  vi.stubEnv('KYC_DEV_SELFIE_UPLOADS_ENABLED', 'true');

  vi.stubEnv('KYC_DEV_SUBMISSION_ENABLED', 'true');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// Create an isolated synthetic investor and session.

async function seedInvestor(
  t: TestContext,
  email: string,
  tokenCharacter: string,
) {
  const result = await t.run(async (ctx) => {
    const now = Date.now();

    const userId = await ctx.db.insert('users', {
      email,
      role: 'investor',
      status: 'active',

      emailVerifiedAt: now - 1000,
      profileCompleted: false,

      createdAt: now,
      updatedAt: now,
    });

    const session = await createSession(
      ctx,
      userId,
      tokenCharacter.repeat(64),
      now,
    );

    return {
      userId,
      sessionId: session.sessionId,
    };
  });

  const client = t.withIdentity({
    issuer: ISSUER,
    subject: result.userId,
    sid: result.sessionId,
  });

  return {
    ...result,
    client,
  };
}

type TestInvestor = Awaited<ReturnType<typeof seedInvestor>>;

// Save complete synthetic personal information.

async function completeProfile(
  investor: TestInvestor,
  overrides: Partial<typeof details> = {},
) {
  const result = await investor.client.mutation(api.profile.personal.update, {
    firstName: 'John',
    lastName: 'Doe',

    details: {
      ...details,
      ...overrides,
    },

    expectedRevision: 0,
    expectedFirstName: null,
    expectedLastName: null,
  });

  expect(result).toMatchObject({
    ok: true,
    profileCompleted: true,
  });
}

// Prepare an application with passport configuration.

async function prepareApplication(investor: TestInvestor) {
  await completeProfile(investor);

  const result = await investor.client.mutation(
    api.kyc.applications.prepareDraft,
    {
      expectedRevision: 1,
    },
  );

  if (!result.ok) {
    throw new Error('Test draft preparation failed.');
  }

  await investor.client.mutation(api.kyc.documents.configure, {
    applicationId: result.applicationId,
    expectedRevision: 0,
    expectedProfileRevision: 1,

    documentType: 'passport',
    issuingCountry: 'Nigeria',
  });

  return result.applicationId;
}

// Generate a real digest for mock evidence bytes.

async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);

  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

// Exercise the internal evidence commit mutations.
//
// These are mock processed-image payloads, not genuine
// identity photographs. Sharp validation is tested
// separately using the live development backend.

async function addEvidence(
  investor: TestInvestor,
  applicationId: Id<'kycApplications'>,
) {
  const kinds = ['identity_front', 'proof_of_address', 'selfie'] as const;

  let revision = 1;

  for (const kind of kinds) {
    const bytes = new TextEncoder().encode(
      `NETRO SYNTHETIC FIXTURE: ${kind}`,
    ).buffer;

    const sha256 = await digest(bytes);

    const target = {
      applicationId,
      expectedRevision: revision,
      expectedProfileRevision: 1,

      bytes,
      sha256,
    };

    if (kind === 'selfie') {
      await investor.client.mutation(internal.kyc.selfie.commitUpload, target);
    } else {
      await investor.client.mutation(internal.kyc.documents.commitUpload, {
        ...target,
        kind,
      });
    }

    revision += 1;
  }

  return revision;
}

// Authentication and profile tests.

describe('Authenticated investor profile', () => {
  it('denies anonymous access to private queries', async () => {
    const t = createTest();

    expect(await t.query(api.auth.identity.current, {})).toBeNull();

    expect(await t.query(api.profile.personal.get, {})).toBeNull();

    expect(await t.query(api.kyc.submission.current, {})).toBeNull();

    expect(await t.query(api.auth.session_management.list, {})).toBeNull();
  });

  it('rejects a session belonging to a different account', async () => {
    const t = createTest();

    const a = await seedInvestor(t, 'alice@example.invalid', 'a');

    const b = await seedInvestor(t, 'bob@example.invalid', 'b');

    const mismatched = t.withIdentity({
      issuer: ISSUER,
      subject: a.userId,
      sid: b.sessionId,
    });

    expect(await mismatched.query(api.auth.identity.current, {})).toBeNull();
  });

  it('updates profile completion from saved information', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    expect(
      await investor.client.query(api.profile.completion.current, {}),
    ).toMatchObject({
      percentage: 20,
      completed: false,
    });

    await completeProfile(investor);

    expect(
      await investor.client.query(api.profile.completion.current, {}),
    ).toMatchObject({
      percentage: 100,
      completed: true,
    });

    const user = await t.run((ctx) => ctx.db.get(investor.userId));

    expect(user?.profileCompleted).toBe(true);
  });

  it('rejects a stale personal information update', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    await completeProfile(investor);

    const result = await investor.client.mutation(api.profile.personal.update, {
      firstName: 'John',
      lastName: 'Doe',
      details,

      expectedRevision: 0,
      expectedFirstName: 'John',
      expectedLastName: 'Doe',
    });

    expect(result).toMatchObject({
      ok: false,
      reason: 'profile_changed',
    });
  });
});

// KYC eligibility tests.

describe('KYC eligibility', () => {
  it('blocks incomplete profiles', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    expect(
      await investor.client.mutation(api.kyc.applications.prepareDraft, {
        expectedRevision: 0,
      }),
    ).toMatchObject({
      ok: false,
      reason: 'not_eligible',
    });
  });

  it('blocks an underage investor', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const today = new Date();

    const dateOfBirth = new Date(Date.UTC(today.getUTCFullYear() - 16, 0, 1))
      .toISOString()
      .slice(0, 10);

    await completeProfile(investor, {
      dateOfBirth,
    });

    expect(
      await investor.client.mutation(api.kyc.applications.prepareDraft, {
        expectedRevision: 1,
      }),
    ).toMatchObject({
      ok: false,
      reason: 'not_eligible',
    });
  });

  it('blocks unsupported residency', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    await completeProfile(investor, {
      country: 'Ghana',
    });

    expect(
      await investor.client.mutation(api.kyc.applications.prepareDraft, {
        expectedRevision: 1,
      }),
    ).toMatchObject({
      ok: false,
      reason: 'not_eligible',
    });
  });

  it('prevents duplicate verification drafts', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const applicationId = await prepareApplication(investor);

    expect(
      await investor.client.mutation(api.kyc.applications.prepareDraft, {
        expectedRevision: 1,
      }),
    ).toMatchObject({
      ok: true,
      applicationId,
      outcome: 'existing',
    });

    const records = await t.run((ctx) =>
      ctx.db.query('kycApplications').collect(),
    );

    expect(records).toHaveLength(1);
  });
});

// Application submission tests.

describe('KYC submission and evidence integrity', () => {
  it('rejects missing evidence', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const applicationId = await prepareApplication(investor);

    await expect(
      investor.client.mutation(api.kyc.submission.submit, {
        applicationId,
        expectedProfileRevision: 1,
        expectedDocumentRevision: 1,
        syntheticAcknowledged: true,
      }),
    ).rejects.toThrow();

    const application = await t.run((ctx) => ctx.db.get(applicationId));

    expect(application?.status).toBe('draft');
  });

  it('rejects corrupted checksums and missing files', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const applicationId = await prepareApplication(investor);

    const revision = await addEvidence(investor, applicationId);

    const evidence = await t.run(async (ctx) => {
      const document = await ctx.db
        .query('kycDocuments')
        .withIndex('by_application_kind', (q) =>
          q.eq('applicationId', applicationId).eq('kind', 'identity_front'),
        )
        .unique();

      if (!document) {
        throw new Error('Test evidence missing.');
      }

      await ctx.db.patch(document._id, {
        sha256: '0'.repeat(64),
      });

      return document;
    });

    const submitArgs = {
      applicationId,
      expectedProfileRevision: 1,
      expectedDocumentRevision: revision,
      syntheticAcknowledged: true as const,
    };

    await expect(
      investor.client.mutation(api.kyc.submission.submit, submitArgs),
    ).rejects.toThrow();

    // Restore the checksum, then remove the mock file.

    await t.run(async (ctx) => {
      await ctx.db.patch(evidence._id, {
        sha256: evidence.sha256,
      });

      await ctx.storage.delete(evidence.storageId);
    });

    await expect(
      investor.client.mutation(api.kyc.submission.submit, submitArgs),
    ).rejects.toThrow();

    expect(
      await investor.client.query(api.kyc.submission.current, {}),
    ).toMatchObject({
      status: 'draft',
      ready: false,
    });
  });

  it('submits once, records the notification and locks evidence', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const applicationId = await prepareApplication(investor);

    const revision = await addEvidence(investor, applicationId);

    expect(
      await investor.client.query(api.kyc.submission.current, {}),
    ).toMatchObject({
      documentsComplete: true,
      selfieComplete: true,
      ready: true,
    });

    const args = {
      applicationId,
      expectedProfileRevision: 1,
      expectedDocumentRevision: revision,
      syntheticAcknowledged: true as const,
    };

    expect(
      await investor.client.mutation(api.kyc.submission.submit, args),
    ).toMatchObject({
      ok: true,
      outcome: 'submitted',
    });

    expect(
      await investor.client.mutation(api.kyc.submission.submit, args),
    ).toMatchObject({
      ok: true,
      outcome: 'already_submitted',
    });

    const records = await t.run(async (ctx) => {
      const events = await ctx.db
        .query('kycReviewEvents')
        .withIndex('by_application', (q) =>
          q.eq('applicationId', applicationId),
        )
        .collect();

      const notifications = await ctx.db
        .query('notifications')
        .withIndex('by_user_event', (q) =>
          q
            .eq('userId', investor.userId)
            .eq('eventKey', `kyc-submitted:${applicationId}`),
        )
        .collect();

      return {
        events: events.filter((event) => event.toStatus === 'submitted'),
        notifications,
      };
    });

    expect(records.events).toHaveLength(1);
    expect(records.notifications).toHaveLength(1);

    await expect(
      investor.client.mutation(api.kyc.documents.remove, {
        applicationId,
        expectedRevision: revision,
        expectedProfileRevision: 1,
        kind: 'identity_front',
      }),
    ).rejects.toThrow();

    await expect(
      investor.client.mutation(api.kyc.selfie.remove, {
        applicationId,
        expectedRevision: revision,
        expectedProfileRevision: 1,
      }),
    ).rejects.toThrow();

    const application = await t.run((ctx) => ctx.db.get(applicationId));

    expect(application?.status).toBe('submitted');
  });

  it('invalidates an outdated identity snapshot', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const applicationId = await prepareApplication(investor);

    const revision = await addEvidence(investor, applicationId);

    await investor.client.mutation(api.profile.personal.update, {
      firstName: 'John',
      lastName: 'Doe',

      details: {
        ...details,
        addressLine1: '20 Synthetic Test Street',
      },

      expectedRevision: 1,
      expectedFirstName: 'John',
      expectedLastName: 'Doe',
    });

    expect(
      await investor.client.query(api.kyc.submission.current, {}),
    ).toMatchObject({
      snapshotCurrent: false,
      ready: false,
    });

    await expect(
      investor.client.mutation(api.kyc.submission.submit, {
        applicationId,
        expectedProfileRevision: 1,
        expectedDocumentRevision: revision,
        syntheticAcknowledged: true,
      }),
    ).rejects.toThrow();
  });

  it('prevents another investor from accessing or submitting the application', async () => {
    const t = createTest();

    const a = await seedInvestor(t, 'alice@example.invalid', 'a');

    const b = await seedInvestor(t, 'bob@example.invalid', 'b');

    const applicationId = await prepareApplication(a);

    const revision = await addEvidence(a, applicationId);

    expect(await b.client.query(api.kyc.submission.current, {})).toBeNull();

    await expect(
      b.client.mutation(api.kyc.submission.submit, {
        applicationId,
        expectedProfileRevision: 1,
        expectedDocumentRevision: revision,
        syntheticAcknowledged: true,
      }),
    ).rejects.toThrow();
  });
});

// Account security tests.

describe('Account session management', () => {
  it('rejects self-revocation and cross-account revocation', async () => {
    const t = createTest();

    const a = await seedInvestor(t, 'alice@example.invalid', 'a');

    const b = await seedInvestor(t, 'bob@example.invalid', 'b');

    await expect(
      a.client.mutation(api.auth.session_management.revokeSession, {
        sessionId: a.sessionId,
      }),
    ).rejects.toThrow();

    await expect(
      a.client.mutation(api.auth.session_management.revokeSession, {
        sessionId: b.sessionId,
      }),
    ).rejects.toThrow();

    expect(await b.client.query(api.auth.identity.current, {})).not.toBeNull();
  });

  it('revokes other sessions without ending the current session', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    const second = await t.run((ctx) =>
      createSession(ctx, investor.userId, 'b'.repeat(64), Date.now()),
    );

    const secondClient = t.withIdentity({
      issuer: ISSUER,
      subject: investor.userId,
      sid: second.sessionId,
    });

    expect(
      await investor.client.query(api.auth.session_management.list, {}),
    ).toMatchObject({
      otherSessions: [{ id: second.sessionId }],
    });

    expect(
      await investor.client.mutation(
        api.auth.session_management.revokeOtherSessions,
        {},
      ),
    ).toMatchObject({
      ok: true,
      revokedCount: 1,
      hasMore: false,
    });

    expect(await secondClient.query(api.auth.identity.current, {})).toBeNull();

    expect(
      await investor.client.query(api.auth.identity.current, {}),
    ).not.toBeNull();

    const session = await t.run((ctx) => ctx.db.get(second.sessionId));

    expect(session?.revocationReason).toBe('logout_all');
  });

  it('rejects expired sessions', async () => {
    const t = createTest();

    const investor = await seedInvestor(t, 'alice@example.invalid', 'a');

    await t.run(async (ctx) => {
      await ctx.db.patch(investor.sessionId, {
        expiresAt: Date.now() - 1000,
      });
    });

    expect(
      await investor.client.query(api.auth.identity.current, {}),
    ).toBeNull();
  });
});
