import { query } from './_generated/server';
import { v } from 'convex/values';

import { getAdminIdentity, getInvestorIdentity } from './auth/identity';
import { formatAtomicAmount } from './wallet/amounts';

const investorCategory = v.union(
  v.literal('all'),
  v.literal('deposits'),
  v.literal('withdrawals'),
  v.literal('investments'),
  v.literal('distributions'),
  v.literal('account'),
  v.literal('financial'),
);

const adminCategory = v.union(
  v.literal('all'),
  v.literal('deposits'),
  v.literal('withdrawals'),
  v.literal('investments'),
  v.literal('distributions'),
  v.literal('verification'),
  v.literal('account'),
);

const MAX_ACTIVITY_LIMIT = 100;

type ActivityCategory =
  | 'deposits'
  | 'withdrawals'
  | 'investments'
  | 'distributions'
  | 'account'
  | 'verification';

type ActivityItem = {
  id: string;
  category: ActivityCategory;
  title: string;
  description: string;
  timestamp: number;
  status: string;
  amountAtomic: string | null;
  currency: string | null;
  secondaryAmountLabel?: string | null;
  direction: 'credit' | 'debit' | 'neutral';
  reference: string | null;
  href: string | null;
  simulated: boolean;
  investor?: { name: string; email: string } | null;
  actor?: string | null;
};

function boundedLimit(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value)) return 30;
  return Math.min(MAX_ACTIVITY_LIMIT, Math.max(1, Math.floor(value)));
}

function withdrawalEventTitle(event: string) {
  const labels: Record<string, string> = {
    requested: 'Withdrawal requested',
    review_started: 'Withdrawal review started',
    approved: 'Withdrawal approved',
    rejected: 'Withdrawal rejected',
    processing_started: 'Withdrawal processing started',
    returned_to_review: 'Withdrawal returned to review',
    completed: 'Withdrawal completed',
    failed: 'Withdrawal failed',
    cancelled: 'Withdrawal cancelled',
  };
  return labels[event] ?? 'Withdrawal updated';
}

function kycEventTitle(event: string, status: string) {
  if (event === 'draft_created') return 'Verification application started';
  if (event === 'draft_refreshed') return 'Verification details updated';
  if (event === 'document_configuration_changed') return 'Verification document details updated';
  if (event === 'document_saved') return 'Verification document uploaded';
  if (event === 'document_removed') return 'Verification document removed';

  const labels: Record<string, string> = {
    submitted: 'Identity verification submitted',
    under_review: 'Identity verification under review',
    more_information_required: 'More information requested',
    approved: 'Identity verification approved',
    rejected: 'Identity verification not approved',
    withdrawn: 'Identity verification withdrawn',
    draft: 'Verification draft updated',
  };
  return labels[status] ?? 'Identity verification updated';
}

function beneficiaryEventTitle(event: string) {
  const labels: Record<string, string> = {
    created: 'Withdrawal destination added',
    verification_succeeded: 'Withdrawal destination verified',
    verification_failed: 'Withdrawal destination verification failed',
    disabled: 'Withdrawal destination disabled',
  };
  return labels[event] ?? 'Withdrawal destination updated';
}

function investorName(user: { firstName?: string; lastName?: string; email: string }) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email;
}

/**
 * Investor-owned activity feed. Every row is read from its domain record or
 * append-only event record; no client-supplied user ID is accepted.
 */
export const list = query({
  args: {
    category: investorCategory,
    limit: v.optional(v.number()),
  },

  handler: async (ctx, args) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;

    const user = identity.user;
    const limit = boundedLimit(args.limit);
    const include = (category: ActivityCategory) =>
      args.category === 'all' ||
      args.category === category ||
      (args.category === 'financial' &&
        (category === 'deposits' ||
          category === 'withdrawals' ||
          category === 'investments' ||
          category === 'distributions'));

    const [
      deposits,
      flutterwaveDeposits,
      withdrawalEvents,
      positions,
      principalReturns,
      returns,
      applications,
      securityNotifications,
      beneficiaryEvents,
      profileEvents,
    ] = await Promise.all([
      include('deposits')
        ? ctx.db.query('deposits')
            .withIndex('by_user_created_at', (q) => q.eq('userId', user._id))
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
      include('deposits')
        ? ctx.db.query('flutterwaveDeposits')
            .withIndex('by_user_created_at', (q) => q.eq('userId', user._id))
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
      include('withdrawals')
        ? ctx.db.query('withdrawalRequestEvents')
            .withIndex('by_user_created_at', (q) => q.eq('userId', user._id))
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
      include('investments')
        ? ctx.db.query('investments')
            .withIndex('by_user_created_at', (q) => q.eq('userId', user._id))
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
      include('distributions')
        ? ctx.db.query('investments')
            .withIndex('by_user_principal_returned_at', (q) => q.eq('userId', user._id).gt('principalReturnedAt', 0))
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
      include('distributions')
        ? ctx.db.query('investmentReturns')
            .withIndex('by_user_created_at', (q) => q.eq('userId', user._id))
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
      include('account')
        ? ctx.db.query('kycApplications')
            .withIndex('by_user', (q) => q.eq('userId', user._id))
            .order('desc')
            .take(10)
        : Promise.resolve([]),
      include('account')
        ? ctx.db.query('notifications')
            .withIndex('by_user_category', (q) =>
              q.eq('userId', user._id).eq('category', 'security'),
            )
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
      include('account')
        ? ctx.db.query('withdrawalBeneficiaryEvents')
            .withIndex('by_user', (q) => q.eq('userId', user._id))
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
      include('account')
        ? ctx.db.query('profileActivityEvents')
            .withIndex('by_user_created_at', (q) => q.eq('userId', user._id))
            .order('desc')
            .take(limit + 1)
        : Promise.resolve([]),
    ]);

    const items: ActivityItem[] = [];

    for (const deposit of deposits) {
      items.push({
        id: `deposit:${deposit._id}`,
        category: 'deposits',
        title: 'USD deposit',
        description: deposit.ledgerCredited
          ? 'Simulated card deposit credited to your USD wallet.'
          : deposit.status === 'succeeded'
            ? 'Payment simulation succeeded; wallet credit is awaiting reconciliation.'
            : 'Simulated card deposit request.',
        timestamp: deposit.createdAt,
        status: deposit.ledgerCredited ? 'completed' : deposit.status === 'succeeded' ? 'pending' : deposit.status,
        amountAtomic: deposit.amountAtomic,
        currency: deposit.currency,
        direction: 'credit',
        reference: deposit.reference,
        href: '/wallet/deposit',
        simulated: true,
      });
    }

    for (const deposit of flutterwaveDeposits) {
      const credited = deposit.status === 'succeeded' && deposit.ledgerCredited;
      items.push({
        id: `card-deposit:${deposit._id}`,
        category: 'deposits',
        title: 'USD card deposit',
        description: credited
          ? 'Card payment verified and credited to your USD wallet.'
          : deposit.status === 'review_required'
            ? 'Card payment verified and is awaiting manual review before wallet credit.'
            : deposit.status === 'pending'
              ? 'Card payment is awaiting confirmation.'
              : deposit.status === 'failed'
                ? 'Card payment could not be completed.'
                : deposit.status === 'expired'
                  ? 'Card payment request expired.'
                  : 'Card payment is awaiting wallet reconciliation.',
        timestamp: deposit.creditedAt ?? deposit.verifiedAt ?? deposit.createdAt,
        status: credited ? 'completed' : deposit.status === 'succeeded' ? 'review_required' : deposit.status,
        amountAtomic: deposit.amountAtomic,
        currency: deposit.currency,
        direction: 'credit',
        reference: deposit.txRef,
        href: '/wallet/deposit',
        simulated: deposit.simulated,
      });
    }

    const withdrawalItems = await Promise.all(
      withdrawalEvents.map(async (event) => {
        const request = await ctx.db.get(event.withdrawalRequestId);
        if (!request || request.userId !== user._id) return null;

        return {
          id: `withdrawal-event:${event._id}`,
          category: 'withdrawals' as const,
          title: withdrawalEventTitle(event.event),
          description: [
            `${request.cryptoAsset} · ${request.network}`,
            event.reason ?? null,
            event.transactionHash ? `Transaction hash: ${event.transactionHash}` : null,
          ].filter(Boolean).join(' · '),
          timestamp: event.createdAt,
          status: event.toStatus,
          amountAtomic: request.amountAtomic,
          currency: 'USD',
          secondaryAmountLabel: request.payoutAmountAtomic !== undefined && request.payoutDecimals !== undefined
            ? `${formatAtomicAmount(request.payoutAmountAtomic, request.payoutDecimals)} ${request.cryptoAsset}`
            : null,
          direction: 'neutral' as const,
          reference: request._id,
          href: '/withdrawals',
          simulated: true,
        };
      }),
    );
    for (const item of withdrawalItems) {
      if (item) items.push(item);
    }

    for (const position of positions) {
      if (include('investments')) {
        items.push({
          id: `investment:${position._id}`,
          category: 'investments',
          title: 'Investment opened',
          description: `${position.productNameSnapshot} · ${(position.returnRateBps / 100).toFixed(2)}% per ${position.frequency} · ${position.returnPeriods ?? 12} periods`,
          timestamp: position.startedAt,
          status: position.status,
          amountAtomic: position.principalAtomic,
          currency: 'USD',
          direction: 'debit',
          reference: position._id,
          href: '/portfolio',
          simulated: true,
        });
      }

    }

    for (const position of principalReturns) {
      if (position.principalReturnedAt === undefined) continue;
      items.push({
        id: `principal-return:${position._id}`,
        category: 'distributions',
        title: 'Original principal returned',
        description: `${position.productNameSnapshot} · maturity settlement`,
        timestamp: position.principalReturnedAt,
        status: 'completed',
        amountAtomic: position.principalAtomic,
        currency: 'USD',
        direction: 'credit',
        reference: position._id,
        href: '/portfolio',
        simulated: true,
      });
    }

    const returnItems = await Promise.all(
      returns.map(async (record) => {
        const position = await ctx.db.get(record.investmentId);
        if (!position || position.userId !== user._id) return null;

        return {
          id: `investment-return:${record._id}`,
          category: 'distributions' as const,
          title: 'Scheduled investment return',
          description: `${position.productNameSnapshot} · ${(record.returnRateBps / 100).toFixed(2)}% per ${record.frequency}`,
          timestamp: record.createdAt,
          status: 'completed',
          amountAtomic: record.returnAmountAtomic,
          currency: 'USD',
          direction: 'credit' as const,
          reference: record.periodKey,
          href: '/portfolio',
          simulated: true,
        };
      }),
    );
    for (const item of returnItems) {
      if (item) items.push(item);
    }

    if (include('account')) {
      for (const application of applications) {
        const events = await ctx.db.query('kycReviewEvents')
          .withIndex('by_application', (q) => q.eq('applicationId', application._id))
          .order('desc')
          .take(limit + 1);

        for (const event of events) {
          items.push({
            id: `kyc-event:${event._id}`,
            category: 'account',
            title: kycEventTitle(event.event, event.toStatus),
            description: event.event === 'status_changed'
              ? `Verification status: ${event.toStatus.replaceAll('_', ' ')}.`
              : 'Identity verification record updated.',
            timestamp: event.createdAt,
            status: event.toStatus,
            amountAtomic: null,
            currency: null,
            direction: 'neutral',
            reference: application._id,
            href: '/profile/verification',
            simulated: false,
          });
        }
      }

      for (const notification of securityNotifications) {
        items.push({
          id: `security:${notification._id}`,
          category: 'account',
          title: notification.title,
          description: notification.message,
          timestamp: notification.createdAt,
          status: 'recorded',
          amountAtomic: null,
          currency: null,
          direction: 'neutral',
          reference: null,
          href: '/profile/security',
          simulated: false,
        });
      }

      for (const event of profileEvents) {
        items.push({
          id: `profile:${event._id}`,
          category: 'account',
          title: 'Profile information updated',
          description: `Personal profile revision ${event.profileRevision} saved. Private profile fields are not shown in activity.`,
          timestamp: event.createdAt,
          status: 'completed',
          amountAtomic: null,
          currency: null,
          direction: 'neutral',
          reference: event._id,
          href: '/profile',
          simulated: false,
        });
      }

      for (const event of beneficiaryEvents) {
        items.push({
          id: `beneficiary:${event._id}`,
          category: 'account',
          title: beneficiaryEventTitle(event.event),
          description: 'Saved withdrawal destination activity.',
          timestamp: event.createdAt,
          status: event.event === 'verification_succeeded'
            ? 'completed'
            : event.event === 'verification_failed'
              ? 'failed'
              : event.event === 'disabled'
                ? 'disabled'
                : 'recorded',
          amountAtomic: null,
          currency: null,
          direction: 'neutral',
          reference: event.beneficiaryId,
          href: '/withdrawals',
          simulated: false,
        });
      }

      if (user.createdAt > 0) {
        items.push({
          id: `account-created:${user._id}`,
          category: 'account',
          title: 'Account created',
          description: 'Netro AI registration.',
          timestamp: user.createdAt,
          status: 'completed',
          amountAtomic: null,
          currency: null,
          direction: 'neutral',
          reference: null,
          href: '/profile',
          simulated: false,
        });
      }
    }

    items.sort((left, right) =>
      right.timestamp - left.timestamp || right.id.localeCompare(left.id),
    );

    const hasMore =
      items.length > limit ||
      deposits.length > limit ||
      flutterwaveDeposits.length > limit ||
      withdrawalEvents.length > limit ||
      positions.length > limit ||
      principalReturns.length > limit ||
      returns.length > limit ||
      securityNotifications.length > limit ||
      beneficiaryEvents.length > limit ||
      profileEvents.length > limit;

    return {
      items: items.slice(0, limit),
      hasMore,
      checkedAt: Date.now(),
    };
  },
});

/** Administrator-wide audit feed across current platform transaction records. */
export const adminList = query({
  args: {
    category: adminCategory,
    limit: v.optional(v.number()),
  },

  handler: async (ctx, args) => {
    const identity = await getAdminIdentity(ctx);
    if (!identity) return null;

    const limit = boundedLimit(args.limit);
    const include = (category: ActivityCategory) =>
      args.category === 'all' || args.category === category;

    const [deposits, flutterwaveDeposits, withdrawalEvents, positions, principalReturns, returns, kycEvents, profileEvents] =
      await Promise.all([
        include('deposits')
          ? ctx.db.query('deposits').withIndex('by_created_at').order('desc').take(limit + 1)
          : Promise.resolve([]),
        include('deposits')
          ? ctx.db.query('flutterwaveDeposits').withIndex('by_created_at').order('desc').take(limit + 1)
          : Promise.resolve([]),
        include('withdrawals')
          ? ctx.db.query('withdrawalRequestEvents').withIndex('by_created_at').order('desc').take(limit + 1)
          : Promise.resolve([]),
        include('investments')
          ? ctx.db.query('investments').withIndex('by_created_at').order('desc').take(limit + 1)
          : Promise.resolve([]),
        include('distributions')
          ? ctx.db.query('investments').withIndex('by_principal_returned_at', (q) => q.gt('principalReturnedAt', 0)).order('desc').take(limit + 1)
          : Promise.resolve([]),
        include('distributions')
          ? ctx.db.query('investmentReturns').withIndex('by_created_at').order('desc').take(limit + 1)
          : Promise.resolve([]),
        include('verification')
          ? ctx.db.query('kycReviewEvents').withIndex('by_created_at').order('desc').take(limit + 1)
          : Promise.resolve([]),
        include('account')
          ? ctx.db.query('profileActivityEvents').withIndex('by_created_at').order('desc').take(limit + 1)
          : Promise.resolve([]),
      ]);

    const items: ActivityItem[] = [];

    const depositItems = await Promise.all(deposits.map(async (deposit) => {
      const user = await ctx.db.get(deposit.userId);
      return {
        id: `deposit:${deposit._id}`,
        category: 'deposits' as const,
        title: 'USD deposit',
        description: deposit.ledgerCredited
          ? 'Simulated card deposit credited.'
          : `Simulated card deposit · ${deposit.status}`,
        timestamp: deposit.createdAt,
        status: deposit.ledgerCredited ? 'completed' : deposit.status === 'succeeded' ? 'pending' : deposit.status,
        amountAtomic: deposit.amountAtomic,
        currency: deposit.currency,
        direction: 'credit' as const,
        reference: deposit.reference,
        href: '/admin/deposits',
        simulated: true,
        investor: user ? { name: investorName(user), email: user.email } : null,
      };
    }));
    items.push(...depositItems);

    const cardDepositItems = await Promise.all(flutterwaveDeposits.map(async (deposit) => {
      const user = await ctx.db.get(deposit.userId);
      const credited = deposit.status === 'succeeded' && deposit.ledgerCredited;
      return {
        id: `card-deposit:${deposit._id}`,
        category: 'deposits' as const,
        title: 'USD card deposit',
        description: credited
          ? 'Card payment verified and credited to the USD wallet.'
          : deposit.status === 'review_required'
            ? 'Card payment verified; manual review is required before wallet credit.'
            : deposit.status === 'pending'
              ? 'Card payment is awaiting confirmation.'
              : deposit.status === 'failed'
                ? 'Card payment could not be completed.'
                : deposit.status === 'expired'
                  ? 'Card payment request expired.'
                  : 'Card payment is awaiting wallet reconciliation.',
        timestamp: deposit.creditedAt ?? deposit.verifiedAt ?? deposit.createdAt,
        status: credited ? 'completed' : deposit.status === 'succeeded' ? 'review_required' : deposit.status,
        amountAtomic: deposit.amountAtomic,
        currency: deposit.currency,
        direction: 'credit' as const,
        reference: deposit.txRef,
        href: '/admin/deposits',
        simulated: deposit.simulated,
        investor: user ? { name: investorName(user), email: user.email } : null,
      };
    }));
    items.push(...cardDepositItems);

    const withdrawalItems = await Promise.all(withdrawalEvents.map(async (event) => {
      const request = await ctx.db.get(event.withdrawalRequestId);
      if (!request) return null;
      const user = await ctx.db.get(request.userId);
      const actor = await ctx.db.get(event.actorUserId);
      return {
        id: `withdrawal-event:${event._id}`,
        category: 'withdrawals' as const,
        title: withdrawalEventTitle(event.event),
        description: [
          `${request.cryptoAsset} · ${request.network}`,
          event.reason ?? null,
          event.transactionHash ? `Transaction hash: ${event.transactionHash}` : null,
        ].filter(Boolean).join(' · '),
        timestamp: event.createdAt,
        status: event.toStatus,
        amountAtomic: request.amountAtomic,
        currency: 'USD',
        secondaryAmountLabel: request.payoutAmountAtomic !== undefined && request.payoutDecimals !== undefined
          ? `${formatAtomicAmount(request.payoutAmountAtomic, request.payoutDecimals)} ${request.cryptoAsset}`
          : null,
        direction: 'neutral' as const,
        reference: request._id,
        href: '/admin/withdrawals',
        simulated: true,
        investor: user ? { name: investorName(user), email: user.email } : null,
        actor: actor ? actor.email : null,
      };
    }));
    for (const item of withdrawalItems) {
      if (item) items.push(item);
    }

    const positionItems = await Promise.all(positions.map(async (position) => {
      const user = await ctx.db.get(position.userId);
      return {
        id: `investment:${position._id}`,
        category: 'investments' as const,
        title: 'Investment opened',
        description: `${position.productNameSnapshot} · ${(position.returnRateBps / 100).toFixed(2)}% per ${position.frequency}`,
        timestamp: position.startedAt,
        status: position.status,
        amountAtomic: position.principalAtomic,
        currency: 'USD',
        direction: 'debit' as const,
        reference: position._id,
        href: '/admin/investments',
        simulated: true,
        investor: user ? { name: investorName(user), email: user.email } : null,
      };
    }));
    if (include('investments')) items.push(...positionItems);

    if (include('distributions')) {
      for (const position of principalReturns) {
        if (position.principalReturnedAt === undefined) continue;
        const user = await ctx.db.get(position.userId);
        items.push({
          id: `principal-return:${position._id}`,
          category: 'distributions',
          title: 'Original principal returned',
          description: `${position.productNameSnapshot} · maturity settlement`,
          timestamp: position.principalReturnedAt,
          status: 'completed',
          amountAtomic: position.principalAtomic,
          currency: 'USD',
          direction: 'credit',
          reference: position._id,
          href: '/admin/investments',
          simulated: true,
          investor: user ? { name: investorName(user), email: user.email } : null,
        });
      }
    }

    const returnItems = await Promise.all(returns.map(async (record) => {
      const [position, user] = await Promise.all([
        ctx.db.get(record.investmentId),
        ctx.db.get(record.userId),
      ]);
      return {
        id: `investment-return:${record._id}`,
        category: 'distributions' as const,
        title: 'Scheduled investment return',
        description: position
          ? `${position.productNameSnapshot} · ${(record.returnRateBps / 100).toFixed(2)}% per ${record.frequency}`
          : 'Investment product',
        timestamp: record.createdAt,
        status: 'completed',
        amountAtomic: record.returnAmountAtomic,
        currency: 'USD',
        direction: 'credit' as const,
        reference: record.periodKey,
        href: '/admin/investments',
        simulated: true,
        investor: user ? { name: investorName(user), email: user.email } : null,
      };
    }));
    items.push(...returnItems);

    const profileItems = await Promise.all(profileEvents.map(async (event) => {
      const user = await ctx.db.get(event.userId);
      const actor = await ctx.db.get(event.actorUserId);
      return {
        id: `profile:${event._id}`,
        category: 'account' as const,
        title: 'Investor profile updated',
        description: `Profile revision ${event.profileRevision} saved. Private profile fields are excluded.`,
        timestamp: event.createdAt,
        status: 'completed',
        amountAtomic: null,
        currency: null,
        direction: 'neutral' as const,
        reference: event._id,
        href: null,
        simulated: false,
        investor: user ? { name: investorName(user), email: user.email } : null,
        actor: actor ? actor.email : null,
      };
    }));
    items.push(...profileItems);

    const verificationItems = await Promise.all(kycEvents.map(async (event) => {
      const [application, actor] = await Promise.all([
        ctx.db.get(event.applicationId),
        ctx.db.get(event.actorUserId),
      ]);
      if (!application) return null;
      const user = await ctx.db.get(application.userId);
      return {
        id: `kyc-event:${event._id}`,
        category: 'verification' as const,
        title: kycEventTitle(event.event, event.toStatus),
        description: event.event === 'status_changed'
          ? `Verification status changed to ${event.toStatus.replaceAll('_', ' ')}.`
          : 'Identity verification record updated.',
        timestamp: event.createdAt,
        status: event.toStatus,
        amountAtomic: null,
        currency: null,
        direction: 'neutral' as const,
        reference: application._id,
        href: '/admin/kyc',
        simulated: false,
        investor: user ? { name: investorName(user), email: user.email } : null,
        actor: actor ? actor.email : null,
      };
    }));
    for (const item of verificationItems) {
      if (item) items.push(item);
    }

    items.sort((left, right) =>
      right.timestamp - left.timestamp || right.id.localeCompare(left.id),
    );

    return {
      items: items.slice(0, limit),
      hasMore:
        items.length > limit ||
        deposits.length > limit ||
        flutterwaveDeposits.length > limit ||
        withdrawalEvents.length > limit ||
        positions.length > limit ||
        principalReturns.length > limit ||
        returns.length > limit ||
        kycEvents.length > limit ||
        profileEvents.length > limit,
      checkedAt: Date.now(),
    };
  },
});
