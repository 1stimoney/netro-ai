import type { MutationCtx } from '../_generated/server';
import type { Id } from '../_generated/dataModel';

interface NotificationInput {
  userId: Id<'users'>;
  category: 'security' | 'platform';
  title: string;
  message: string;
  eventKey: string;
  createdAt: number;
}

async function createNotification(ctx: MutationCtx, input: NotificationInput) {
  const existing = await ctx.db
    .query('notifications')
    .withIndex('by_user_event', (q) =>
      q.eq('userId', input.userId).eq('eventKey', input.eventKey),
    )
    .unique();

  if (existing) return existing._id;

  return await ctx.db.insert('notifications', input);
}

// Authentication notifications.

export async function recordSessionNotifications(
  ctx: MutationCtx,
  userId: Id<'users'>,
  sessionId: Id<'sessions'>,
  now: number,
) {
  await createNotification(ctx, {
    userId,
    category: 'platform',
    title: 'Welcome to Netro AI',
    message:
      'Your account is ready. Explore your personal workspace as new Netro AI services become available.',
    eventKey: 'account-welcome-v1',
    createdAt: now,
  });

  await createNotification(ctx, {
    userId,
    category: 'security',
    title: 'New sign-in',
    message:
      'A new authenticated session was established for your account using email verification. If you do not recognize this activity, secure your email account.',
    eventKey: `session-created:${sessionId}`,
    createdAt: now,
  });
}

// KYC submission notification.

export async function recordKycSubmissionNotification(
  ctx: MutationCtx,
  userId: Id<'users'>,
  applicationId: Id<'kycApplications'>,
  now: number,
) {
  return await createNotification(ctx, {
    userId,
    category: 'platform',
    title: 'Verification application submitted',
    message:
      'Your development verification application has been recorded. Review your verification workspace for its current status. This submission does not constitute identity approval.',
    eventKey: `kyc-submitted:${applicationId}`,
    createdAt: now,
  });
}

// Remote session revocation notification.

export async function recordSessionRevocationNotification(
  ctx: MutationCtx,
  userId: Id<'users'>,
  revokedSessionId: Id<'sessions'>,
  count: number,
  now: number,
) {
  if (count < 1) return;

  return await createNotification(ctx, {
    userId,
    category: 'security',

    title: count === 1 ? 'Account session revoked' : 'Account sessions revoked',

    message:
      count === 1
        ? 'An authenticated session was ended through your account security settings. Your current session remains active.'
        : `${count} authenticated sessions were ended through your account security settings. Your current session remains active.`,

    eventKey: `session-revoked:${revokedSessionId}`,
    createdAt: now,
  });
}


// Administrator KYC review notifications.

export async function recordKycReviewNotification(
  ctx: MutationCtx,
  userId: Id<'users'>,
  applicationId: Id<'kycApplications'>,
  status: 'under_review' | 'approved' | 'rejected',
  reason: string | undefined,
  now: number,
) {
  const messages = {
    under_review: {
      title: 'Identity verification under review',
      message: 'Your identity verification application is now being reviewed by the Netro AI team.',
    },
    approved: {
      title: 'Identity verification approved',
      message: 'Your identity verification has been approved. You can now request crypto withdrawals if your USD wallet is active.',
    },
    rejected: {
      title: 'Identity verification not approved',
      message: reason
        ? `Your identity verification was not approved. Reviewer note: ${reason}`
        : 'Your identity verification was not approved. Review your verification workspace for the next steps.',
    },
  } as const;

  return await createNotification(ctx, {
    userId,
    category: 'platform',
    title: messages[status].title,
    message: messages[status].message,
    eventKey: `kyc-review:${applicationId}:${status}:${now}`,
    createdAt: now,
  });
}
