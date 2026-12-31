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

// Existing authentication notifications.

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
