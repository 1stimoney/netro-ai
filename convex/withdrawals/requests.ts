import {
  query,
  mutation,
  type QueryCtx,
  type MutationCtx,
} from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError, v } from 'convex/values';

import {
  getAdminIdentity,
  getInvestorIdentity,
  requireAdmin,
  requireInvestor,
} from '../auth/identity';

import { KYC_POLICY } from '../kyc/policy';
import { getKycEligibility } from '../kyc/eligibility';

import { getUsdSandboxAsset } from '../wallet/usd';
import { readAccountGroup } from '../wallet/accounts';
import {
  formatAtomicAmount,
  parseAtomic,
  parseDisplayAmount,
} from '../wallet/amounts';
import {
  postLedgerTransaction,
  reverseLedgerTransaction,
} from '../wallet/ledger';

import {
  canInvestorCancelWithdrawal,
  isAllowedWithdrawalTransition,
  isMockWithdrawalEnabled,
  parseWithdrawalAmount,
  validateWithdrawalRequestKey,
  WITHDRAWAL_POLICY,
} from './policy';

import {
  getCryptoNetworkSpec,
  normalizeCryptoDestinationAddress,
  normalizeCryptoTransactionHash,
  parseCryptoAmountAtomic,
  parseExchangeRateUsdAtomic,
  validatePayoutConversion,
} from './crypto_policy';

import { withdrawalRequestStatus } from './requests_table';

type RequestCtx = QueryCtx | MutationCtx;
type WithdrawalRequest = Doc<'withdrawalRequests'>;
type WithdrawalStatus = WithdrawalRequest['status'];
type WithdrawalEvent = Doc<'withdrawalRequestEvents'>['event'];

const INVESTOR_LIST_LIMIT = 50;
const ADMIN_LIST_LIMIT = 100;
const ADMIN_EVENT_LIMIT = 100;

function fail(message: string): never {
  throw new ConvexError(message);
}

async function getMinimumWithdrawalAmount(ctx: RequestCtx) {
  const settings = await ctx.db
    .query('withdrawalSettings')
    .withIndex('by_key', (q) => q.eq('key', 'global'))
    .unique();

  return settings?.minimumAmountAtomic ??
    WITHDRAWAL_POLICY.minimumAmountAtomic;
}

async function latestApplication(
  ctx: RequestCtx,
  userId: Id<'users'>,
) {
  return await ctx.db
    .query('kycApplications')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .order('desc')
    .first();
}

/**
 * Recheck approved KYC and the current identity revision at request time.
 * A stale or withdrawn approval must never authorize a new payout request.
 */
async function requireApprovedKyc(
  ctx: RequestCtx,
  user: Doc<'users'>,
) {
  const now = Date.now();
  const application = await latestApplication(ctx, user._id);

  if (
    !application ||
    application.status !== 'approved' ||
    !Number.isFinite(application.reviewedAt) ||
    !application.reviewedAt ||
    application.reviewedAt > now
  ) {
    fail('Approved identity verification is required before withdrawing.');
  }

  const { record, summary } = await getKycEligibility(ctx, user, now);

  const snapshotCurrent =
    record !== null &&
    record.revision === application.profileRevision &&
    application.policyVersion === KYC_POLICY.version &&
    application.identitySnapshot.firstName === user.firstName &&
    application.identitySnapshot.lastName === user.lastName &&
    application.identitySnapshot.email === user.email;

  if (!summary.eligible || !snapshotCurrent) {
    fail('Your approved identity verification is no longer current.');
  }

  return application;
}

async function requireUsdWallet(
  ctx: RequestCtx,
  user: Doc<'users'>,
) {
  const wallet = await ctx.db
    .query('wallets')
    .withIndex('by_user', (q) => q.eq('userId', user._id))
    .unique();

  if (!wallet || wallet.status !== 'active') {
    fail('An active investor wallet is required.');
  }

  const asset = await getUsdSandboxAsset(ctx);

  if (!asset || asset.status !== 'enabled') {
    fail('The USD_TEST asset is unavailable.');
  }

  const accounts = await readAccountGroup(ctx, asset._id, wallet._id);

  if (!accounts || wallet.usdSandboxPreparedAt === undefined) {
    fail('Prepare your USD wallet before requesting a withdrawal.');
  }

  return { wallet, asset, accounts };
}

function requireAccount(
  accounts: Doc<'ledgerAccounts'>[] | null,
  kind: Doc<'ledgerAccounts'>['kind'],
) {
  const account = accounts?.find((item) => item.kind === kind);

  if (!account) {
    fail('The wallet accounting records are incomplete.');
  }

  return account;
}

async function enforceRequestLimits(
  ctx: MutationCtx,
  userId: Id<'users'>,
  now: number,
) {
  const pendingStatuses = [
    'pending',
    'under_review',
    'approved',
    'processing',
  ] as const;

  const activeRequests = await Promise.all(
    pendingStatuses.map((status) =>
      ctx.db
        .query('withdrawalRequests')
        .withIndex('by_user_status', (q) =>
          q.eq('userId', userId).eq('status', status),
        )
        .take(WITHDRAWAL_POLICY.maximumPendingPerInvestor + 1),
    ),
  );

  const activeCount = activeRequests.reduce(
    (total, records) => total + records.length,
    0,
  );

  if (activeCount >= WITHDRAWAL_POLICY.maximumPendingPerInvestor) {
    fail('You have reached the maximum number of pending withdrawals.');
  }

  const hourly = await ctx.db
    .query('withdrawalRequests')
    .withIndex('by_user_created_at', (q) =>
      q
        .eq('userId', userId)
        .gte('createdAt', now - WITHDRAWAL_POLICY.hourlyWindowMs),
    )
    .take(WITHDRAWAL_POLICY.maximumRequestsPerHour + 1);

  if (hourly.length >= WITHDRAWAL_POLICY.maximumRequestsPerHour) {
    fail('You have reached the hourly withdrawal request limit.');
  }

  const daily = await ctx.db
    .query('withdrawalRequests')
    .withIndex('by_user_created_at', (q) =>
      q
        .eq('userId', userId)
        .gte('createdAt', now - WITHDRAWAL_POLICY.dailyWindowMs),
    )
    .take(WITHDRAWAL_POLICY.maximumRequestsPer24Hours + 1);

  if (daily.length >= WITHDRAWAL_POLICY.maximumRequestsPer24Hours) {
    fail('You have reached the daily withdrawal request limit.');
  }
}

function serializeRequest(request: WithdrawalRequest) {
  return {
    id: request._id,
    currency: request.currency,
    amountAtomic: request.amountAtomic,
    cryptoAsset: request.cryptoAsset,
    network: request.network,
    destinationAddress: request.destinationAddress,
    status: request.status,
    payoutAmountAtomic: request.payoutAmountAtomic ?? null,
    payoutDecimals: request.payoutDecimals ?? null,
    exchangeRateUsdAtomic: request.exchangeRateUsdAtomic ?? null,
    exchangeRateDecimals: request.exchangeRateDecimals ?? null,
    transactionHash: request.transactionHash ?? null,
    adminReason: request.adminReason ?? null,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    reviewedAt: request.reviewedAt ?? null,
    approvedAt: request.approvedAt ?? null,
    processingAt: request.processingAt ?? null,
    completedAt: request.completedAt ?? null,
    rejectedAt: request.rejectedAt ?? null,
    failedAt: request.failedAt ?? null,
    cancelledAt: request.cancelledAt ?? null,
  };
}

async function notifyInvestor(
  ctx: MutationCtx,
  input: {
    userId: Id<'users'>;
    eventKey: string;
    title: string;
    message: string;
    createdAt: number;
  },
) {
  const existing = await ctx.db
    .query('notifications')
    .withIndex('by_user_event', (q) =>
      q.eq('userId', input.userId).eq('eventKey', input.eventKey),
    )
    .unique();

  if (existing) return;

  await ctx.db.insert('notifications', {
    userId: input.userId,
    category: 'platform',
    title: input.title,
    message: input.message,
    eventKey: input.eventKey,
    createdAt: input.createdAt,
  });
}

async function recordEvent(
  ctx: MutationCtx,
  input: {
    request: WithdrawalRequest;
    actorUserId: Id<'users'>;
    actorRole: 'investor' | 'admin' | 'super_admin';
    event: WithdrawalEvent;
    toStatus: WithdrawalStatus;
    fromStatus?: WithdrawalStatus;
    reason?: string;
    transactionHash?: string;
    createdAt: number;
  },
) {
  await ctx.db.insert('withdrawalRequestEvents', {
    withdrawalRequestId: input.request._id,
    userId: input.request.userId,
    actorUserId: input.actorUserId,
    actorRole: input.actorRole,
    event: input.event,
    ...(input.fromStatus ? { fromStatus: input.fromStatus } : {}),
    toStatus: input.toStatus,
    ...(input.reason ? { reason: input.reason } : {}),
    ...(input.transactionHash
      ? { transactionHash: input.transactionHash }
      : {}),
    createdAt: input.createdAt,
  });
}

function normalizeAdminReason(input: string | undefined, required: boolean) {
  const reason = input?.normalize('NFKC').trim() ?? '';

  if (required && reason.length === 0) {
    fail('A reason is required for this withdrawal action.');
  }

  if (
    reason.length > 500 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(reason)
  ) {
    fail('The withdrawal reason is invalid or too long.');
  }

  return reason || undefined;
}

async function releaseReservation(
  ctx: MutationCtx,
  request: WithdrawalRequest,
) {
  return await reverseLedgerTransaction(ctx, {
    transactionId: request.reservationTransactionId,
    idempotencyKey: `withdrawal-release:${request._id}`,
    sourceKey: `withdrawal-release:${request._id}`,
  });
}

async function settleReservation(
  ctx: MutationCtx,
  request: WithdrawalRequest,
) {
  const investorAccounts = await readAccountGroup(
    ctx,
    request.assetId,
    request.walletId,
  );
  const platformAccounts = await readAccountGroup(ctx, request.assetId);

  const reserved = requireAccount(investorAccounts, 'investor_reserved');
  const custody = requireAccount(platformAccounts, 'platform_custody');

  return await postLedgerTransaction(ctx, {
    assetId: request.assetId,
    idempotencyKey: `withdrawal-settlement:${request._id}`,
    sourceKey: `withdrawal-settlement:${request._id}`,
    entries: [
      {
        accountId: reserved._id,
        side: 'debit',
        amountAtomic: request.amountAtomic,
      },
      {
        accountId: custody._id,
        side: 'credit',
        amountAtomic: request.amountAtomic,
      },
    ],
  });
}

/**
 * Public-to-investor withdrawal limits. Available balance is returned by the
 * wallet query; the backend rechecks it atomically when a request is created.
 */
export const configuration = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;

    return {
      currency: 'USD' as const,
      decimals: WITHDRAWAL_POLICY.decimals,
      minimumAmountAtomic: await getMinimumWithdrawalAmount(ctx),
      maximumAmountAtomic: WITHDRAWAL_POLICY.maximumAmountAtomic,
    };
  },
});

/** Administrator view of the currently effective withdrawal policy. */
export const adminConfiguration = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getAdminIdentity(ctx);
    if (!identity) return null;

    const settings = await ctx.db
      .query('withdrawalSettings')
      .withIndex('by_key', (q) => q.eq('key', 'global'))
      .unique();

    const editor = settings ? await ctx.db.get(settings.updatedBy) : null;

    return {
      minimumAmountAtomic:
        settings?.minimumAmountAtomic ??
        WITHDRAWAL_POLICY.minimumAmountAtomic,
      maximumAmountAtomic: WITHDRAWAL_POLICY.maximumAmountAtomic,
      decimals: WITHDRAWAL_POLICY.decimals,
      updatedAt: settings?.updatedAt ?? null,
      updatedByEmail: editor?.email ?? null,
    };
  },
});

/** Only an authenticated administrator can change the global minimum. */
export const updateMinimum = mutation({
  args: {
    minimumAmount: v.string(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireAdmin(ctx);

    let minimumAmountAtomic: string;

    try {
      minimumAmountAtomic = parseDisplayAmount(
        args.minimumAmount,
        WITHDRAWAL_POLICY.decimals,
      );
    } catch {
      fail('Enter a valid minimum withdrawal amount in USD with up to two decimal places.');
    }

    if (parseAtomic(minimumAmountAtomic) < BigInt('1')) {
      fail('The minimum withdrawal limit must be at least $0.01.');
    }

    if (
      parseAtomic(minimumAmountAtomic) >
      parseAtomic(WITHDRAWAL_POLICY.maximumAmountAtomic)
    ) {
      fail('The minimum withdrawal limit cannot exceed the $10,000.00 maximum.');
    }

    const now = Date.now();
    const existing = await ctx.db
      .query('withdrawalSettings')
      .withIndex('by_key', (q) => q.eq('key', 'global'))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        minimumAmountAtomic,
        updatedBy: user._id,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert('withdrawalSettings', {
        key: 'global',
        minimumAmountAtomic,
        updatedBy: user._id,
        updatedAt: now,
      });
    }

    return {
      ok: true as const,
      minimumAmountAtomic,
      updatedAt: now,
    };
  },
});

/**
 * Investor-owned withdrawal history. Destination addresses are returned only
 * to the authenticated owner of each request.
 */
export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) return null;

    const records = await ctx.db
      .query('withdrawalRequests')
      .withIndex('by_user_created_at', (q) =>
        q.eq('userId', identity.user._id),
      )
      .order('desc')
      .take(INVESTOR_LIST_LIMIT);

    return {
      currency: 'USD' as const,
      environment: 'sandbox' as const,
      livePayoutsEnabled: false as const,
      requests: records.map(serializeRequest),
    };
  },
});

/**
 * Create a crypto withdrawal request and reserve the investor's USD_TEST
 * balance in the same atomic Convex mutation.
 */
export const create = mutation({
  args: {
    requestKey: v.string(),
    amount: v.string(),
    cryptoAsset: v.union(v.literal('USDT'), v.literal('BTC')),
    network: v.union(v.literal('TRC20'), v.literal('BITCOIN')),
    destinationAddress: v.string(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    if (!isMockWithdrawalEnabled()) {
      fail('Crypto withdrawal requests are currently disabled.');
    }

    validateWithdrawalRequestKey(args.requestKey);

    // Parse precision and the hard maximum first so idempotent retries of
    // existing requests remain recoverable if an admin later raises the minimum.
    const amountAtomic = parseWithdrawalAmount(args.amount, '0');
    getCryptoNetworkSpec(args.cryptoAsset, args.network);

    const destinationAddress = await normalizeCryptoDestinationAddress(
      args.cryptoAsset,
      args.network,
      args.destinationAddress,
    );

    const existing = await ctx.db
      .query('withdrawalRequests')
      .withIndex('by_user_request_key', (q) =>
        q.eq('userId', user._id).eq('requestKey', args.requestKey),
      )
      .unique();

    if (existing) {
      const sameRequest =
        existing.amountAtomic === amountAtomic &&
        existing.cryptoAsset === args.cryptoAsset &&
        existing.network === args.network &&
        existing.destinationAddress === destinationAddress;

      if (!sameRequest) {
        fail('This withdrawal request key was reused with different details.');
      }

      return {
        ok: true as const,
        withdrawalId: existing._id,
        status: existing.status,
        duplicate: true as const,
      };
    }

    const minimumAmountAtomic = await getMinimumWithdrawalAmount(ctx);

    if (parseAtomic(amountAtomic) < parseAtomic(minimumAmountAtomic)) {
      fail(
        `The minimum withdrawal amount is $\${formatAtomicAmount(
          minimumAmountAtomic,
          WITHDRAWAL_POLICY.decimals,
        )}.`,
      );
    }

    const { wallet, asset, accounts } = await requireUsdWallet(ctx, user);

    await requireApprovedKyc(ctx, user);

    const now = Date.now();

    await enforceRequestLimits(ctx, user._id, now);

    const available = requireAccount(accounts, 'investor_available');
    const reserved = requireAccount(accounts, 'investor_reserved');

    if (parseAtomic(available.balanceAtomic) < parseAtomic(amountAtomic)) {
      fail('Your available USD balance is insufficient for this withdrawal.');
    }

    const reservation = await postLedgerTransaction(ctx, {
      assetId: asset._id,
      idempotencyKey: `withdrawal-reserve:${args.requestKey}`,
      sourceKey: `withdrawal-request:${args.requestKey}`,
      entries: [
        {
          accountId: available._id,
          side: 'debit',
          amountAtomic,
        },
        {
          accountId: reserved._id,
          side: 'credit',
          amountAtomic,
        },
      ],
    });

    const withdrawalId = await ctx.db.insert('withdrawalRequests', {
      userId: user._id,
      walletId: wallet._id,
      assetId: asset._id,

      currency: 'USD',
      amountAtomic,

      cryptoAsset: args.cryptoAsset,
      network: args.network,
      destinationAddress,

      status: 'pending',
      requestKey: args.requestKey,

      reservationTransactionId: reservation.transactionId,

      createdAt: now,
      updatedAt: now,
    });

    const request = await ctx.db.get(withdrawalId);

    if (!request) {
      fail('The withdrawal request could not be created.');
    }

    await recordEvent(ctx, {
      request,
      actorUserId: user._id,
      actorRole: 'investor',
      event: 'requested',
      toStatus: 'pending',
      createdAt: now,
    });

    await notifyInvestor(ctx, {
      userId: user._id,
      eventKey: `withdrawal-requested:${withdrawalId}`,
      title: 'Withdrawal request received',
      message:
        'Your crypto withdrawal request has been received. The amount is reserved while an administrator reviews it.',
      createdAt: now,
    });

    return {
      ok: true as const,
      withdrawalId,
      status: 'pending' as const,
      duplicate: false as const,
    };
  },
});

/**
 * Cancellation is owner-scoped and allowed only before admin review begins.
 * The reserved amount is released by reversing the original ledger posting.
 */
export const cancel = mutation({
  args: {
    withdrawalId: v.id('withdrawalRequests'),
    expectedUpdatedAt: v.number(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);
    const request = await ctx.db.get(args.withdrawalId);

    if (!request || request.userId !== user._id) {
      fail('Withdrawal request unavailable.');
    }

    if (request.status === 'cancelled') {
      return {
        ok: true as const,
        status: 'cancelled' as const,
        duplicate: true as const,
      };
    }

    if (!canInvestorCancelWithdrawal(request.status)) {
      fail('This withdrawal can no longer be cancelled by the investor.');
    }

    if (request.updatedAt !== args.expectedUpdatedAt) {
      fail('The withdrawal request changed. Refresh and try again.');
    }

    const release = await releaseReservation(ctx, request);
    const now = Date.now();

    await ctx.db.patch(request._id, {
      status: 'cancelled',
      cancelledAt: now,
      releaseTransactionId: release.transactionId,
      updatedAt: now,
    });

    await recordEvent(ctx, {
      request,
      actorUserId: user._id,
      actorRole: 'investor',
      event: 'cancelled',
      fromStatus: request.status,
      toStatus: 'cancelled',
      createdAt: now,
    });

    await notifyInvestor(ctx, {
      userId: user._id,
      eventKey: `withdrawal-cancelled:${request._id}`,
      title: 'Withdrawal request cancelled',
      message: 'Your withdrawal request was cancelled and the reserved USD balance was released.',
      createdAt: now,
    });

    return {
      ok: true as const,
      status: 'cancelled' as const,
      duplicate: false as const,
    };
  },
});

/**
 * Admin-only queue. It returns the destination address because an operator
 * needs it to make the manual payout, but never returns KYC document content.
 */
export const adminList = query({
  args: {
    status: v.optional(
      v.union(v.literal('all'), withdrawalRequestStatus),
    ),
  },

  handler: async (ctx, args) => {
    const identity = await getAdminIdentity(ctx);

    if (!identity) return null;

    const status = args.status ?? 'all';

    const records =
      status === 'all'
        ? await ctx.db
            .query('withdrawalRequests')
            .withIndex('by_created_at')
            .order('desc')
            .take(ADMIN_LIST_LIMIT)
        : await ctx.db
            .query('withdrawalRequests')
            .withIndex('by_status_created_at', (q) =>
              q.eq('status', status),
            )
            .order('desc')
            .take(ADMIN_LIST_LIMIT);

    const requests = await Promise.all(
      records.map(async (request) => {
        const investor = await ctx.db.get(request.userId);

        return {
          ...serializeRequest(request),
          investor: investor
            ? {
                id: investor._id,
                email: investor.email,
                firstName: investor.firstName ?? null,
                lastName: investor.lastName ?? null,
              }
            : null,
        };
      }),
    );

    return {
      requests,
      checkedAt: Date.now(),
    };
  },
});

/** Admin-only append-only audit history for one withdrawal. */
export const adminEvents = query({
  args: {
    withdrawalId: v.id('withdrawalRequests'),
  },

  handler: async (ctx, args) => {
    const identity = await getAdminIdentity(ctx);

    if (!identity) return null;

    const request = await ctx.db.get(args.withdrawalId);

    if (!request) return null;

    const events = await ctx.db
      .query('withdrawalRequestEvents')
      .withIndex('by_withdrawal', (q) =>
        q.eq('withdrawalRequestId', request._id),
      )
      .order('desc')
      .take(ADMIN_EVENT_LIMIT);

    return events.map((event) => ({
      id: event._id,
      actorUserId: event.actorUserId,
      actorRole: event.actorRole,
      event: event.event,
      fromStatus: event.fromStatus ?? null,
      toStatus: event.toStatus,
      reason: event.reason ?? null,
      transactionHash: event.transactionHash ?? null,
      createdAt: event.createdAt,
    }));
  },
});

/**
 * All admin actions are explicit, concurrency-checked and audited.
 * Completion records the exact crypto amount, exchange rate and transaction
 * hash, then consumes the reserved USD liability in the ledger.
 */
export const adminTransition = mutation({
  args: {
    withdrawalId: v.id('withdrawalRequests'),
    expectedUpdatedAt: v.number(),
    action: v.union(
      v.literal('start_review'),
      v.literal('approve'),
      v.literal('reject'),
      v.literal('start_processing'),
      v.literal('return_to_review'),
      v.literal('complete'),
      v.literal('fail'),
    ),
    reason: v.optional(v.string()),
    cryptoAmount: v.optional(v.string()),
    exchangeRateUsd: v.optional(v.string()),
    transactionHash: v.optional(v.string()),
    confirmedOnChain: v.optional(v.boolean()),
    confirmedNoTransfer: v.optional(v.boolean()),
  },

  handler: async (ctx, args) => {
    const { user } = await requireAdmin(ctx);
    const request = await ctx.db.get(args.withdrawalId);

    if (!request) {
      fail('Withdrawal request unavailable.');
    }

    if (request.updatedAt !== args.expectedUpdatedAt) {
      fail('The withdrawal request changed. Refresh the queue and try again.');
    }

    const now = Date.now();
    const fromStatus = request.status;
    const reason = normalizeAdminReason(
      args.reason,
      args.action === 'reject' ||
        args.action === 'return_to_review' ||
        args.action === 'fail',
    );

    let toStatus: WithdrawalStatus;
    let event: WithdrawalEvent;
    let transactionHash: string | undefined;

    if (args.action === 'start_review') {
      toStatus = 'under_review';
      event = 'review_started';
    } else if (args.action === 'approve') {
      toStatus = 'approved';
      event = 'approved';
    } else if (args.action === 'start_processing') {
      toStatus = 'processing';
      event = 'processing_started';
    } else if (args.action === 'return_to_review') {
      toStatus = 'under_review';
      event = 'returned_to_review';
    } else if (args.action === 'reject') {
      toStatus = 'rejected';
      event = 'rejected';
    } else if (args.action === 'fail') {
      toStatus = 'failed';
      event = 'failed';
    } else {
      toStatus = 'completed';
      event = 'completed';
    }

    if (!isAllowedWithdrawalTransition(fromStatus, toStatus)) {
      fail(`A withdrawal cannot move from ${fromStatus} to ${toStatus}.`);
    }

    if (args.action === 'complete') {
      if (
        args.confirmedOnChain !== true ||
        !args.cryptoAmount ||
        !args.exchangeRateUsd ||
        !args.transactionHash
      ) {
        fail('Confirm the on-chain payment and enter its amount, rate and transaction hash.');
      }

      const spec = getCryptoNetworkSpec(request.cryptoAsset, request.network);
      const payoutAmountAtomic = parseCryptoAmountAtomic(
        request.cryptoAsset,
        request.network,
        args.cryptoAmount,
      );
      const exchangeRateUsdAtomic = parseExchangeRateUsdAtomic(
        args.exchangeRateUsd,
      );
      validatePayoutConversion(
        request.amountAtomic,
        payoutAmountAtomic,
        spec.decimals,
        exchangeRateUsdAtomic,
      );
      transactionHash = normalizeCryptoTransactionHash(args.transactionHash);

      const duplicateHash = await ctx.db
        .query('withdrawalRequests')
        .withIndex('by_transaction_hash', (q) =>
          q.eq('transactionHash', transactionHash),
        )
        .unique();

      if (duplicateHash && duplicateHash._id !== request._id) {
        fail('This blockchain transaction hash is already recorded.');
      }

      const settlement = await settleReservation(ctx, request);

      await ctx.db.patch(request._id, {
        status: 'completed',
        payoutAmountAtomic,
        payoutDecimals: spec.decimals,
        exchangeRateUsdAtomic,
        exchangeRateDecimals: spec.rateDecimals,
        transactionHash,
        completedBy: user._id,
        completedAt: now,
        settlementTransactionId: settlement.transactionId,
        updatedAt: now,
      });
    } else if (args.action === 'reject') {
      const release = await releaseReservation(ctx, request);

      await ctx.db.patch(request._id, {
        status: 'rejected',
        adminReason: reason,
        rejectedBy: user._id,
        rejectedAt: now,
        releaseTransactionId: release.transactionId,
        updatedAt: now,
      });
    } else if (args.action === 'fail') {
      if (args.confirmedNoTransfer !== true) {
        fail('Confirm that no crypto was transferred before releasing the reserved balance.');
      }

      const release = await releaseReservation(ctx, request);

      await ctx.db.patch(request._id, {
        status: 'failed',
        adminReason: reason,
        failedBy: user._id,
        failedAt: now,
        releaseTransactionId: release.transactionId,
        updatedAt: now,
      });
    } else if (args.action === 'start_review') {
      await ctx.db.patch(request._id, {
        status: 'under_review',
        reviewedBy: user._id,
        reviewedAt: now,
        updatedAt: now,
      });
    } else if (args.action === 'approve') {
      await ctx.db.patch(request._id, {
        status: 'approved',
        approvedBy: user._id,
        approvedAt: now,
        updatedAt: now,
      });
    } else if (args.action === 'start_processing') {
      await ctx.db.patch(request._id, {
        status: 'processing',
        processingBy: user._id,
        processingAt: now,
        updatedAt: now,
      });
    } else {
      await ctx.db.patch(request._id, {
        status: 'under_review',
        adminReason: reason,
        updatedAt: now,
      });
    }

    await recordEvent(ctx, {
      request,
      actorUserId: user._id,
      actorRole: user.role,
      event,
      fromStatus,
      toStatus,
      ...(reason ? { reason } : {}),
      ...(transactionHash ? { transactionHash } : {}),
      createdAt: now,
    });

    const statusMessage: Record<WithdrawalStatus, string> = {
      pending: 'Your withdrawal request is pending review.',
      under_review: 'Your withdrawal request is being reviewed by our team.',
      approved: 'Your withdrawal request has been approved.',
      processing: 'Your crypto withdrawal is being processed.',
      completed: 'Your crypto withdrawal has been marked complete. Check the transaction reference in your account.',
      rejected: 'Your withdrawal request was rejected. The reserved USD balance has been released.',
      failed: 'Your crypto transfer was marked failed. The reserved USD balance has been released.',
      cancelled: 'Your withdrawal request was cancelled.',
    };

    await notifyInvestor(ctx, {
      userId: request.userId,
      eventKey: `withdrawal-status:${request._id}:${now}`,
      title: `Withdrawal ${toStatus.replaceAll('_', ' ')}`,
      message: statusMessage[toStatus],
      createdAt: now,
    });

    return {
      ok: true as const,
      withdrawalId: request._id,
      status: toStatus,
      duplicate: false as const,
    };
  },
});
