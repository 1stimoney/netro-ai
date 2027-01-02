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
  requireInvestor,
} from '../auth/identity';

import { KYC_POLICY } from '../kyc/policy';
import { getKycEligibility } from '../kyc/eligibility';

import { getUsdSandboxAsset, isUsdSandboxEnabled } from '../wallet/usd';
import { readAccountGroup } from '../wallet/accounts';
import { parseAtomic } from '../wallet/amounts';
import { postLedgerTransaction } from '../wallet/ledger';

import { INVESTMENT_POLICY, getReturnDueAt, parseInvestmentAmount } from './policy';

type PositionCtx = QueryCtx | MutationCtx;

function fail(message: string): never {
  throw new ConvexError(message);
}

function validateRequestKey(value: string) {
  if (!/^[a-f0-9]{32}$/.test(value)) {
    fail('Invalid investment request reference.');
  }
}

async function latestApplication(ctx: PositionCtx, userId: Id<'users'>) {
  return await ctx.db
    .query('kycApplications')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .order('desc')
    .first();
}

async function requireApprovedKyc(ctx: PositionCtx, user: Doc<'users'>) {
  const now = Date.now();
  const application = await latestApplication(ctx, user._id);

  if (
    !application ||
    application.status !== 'approved' ||
    !Number.isFinite(application.reviewedAt) ||
    !application.reviewedAt ||
    application.reviewedAt > now
  ) {
    fail('Approved identity verification is required before investing.');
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
}

function requireAccount(
  accounts: Doc<'ledgerAccounts'>[] | null,
  kind: Doc<'ledgerAccounts'>['kind'],
) {
  const account = accounts?.find((item) => item.kind === kind);
  if (!account) fail('Wallet accounting records are incomplete.');
  return account;
}

/** Authenticated investor positions and their return history. */
export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;

    const positions = await ctx.db
      .query('investments')
      .withIndex('by_user_created_at', (q) => q.eq('userId', identity.user._id))
      .order('desc')
      .take(100);

    const returns = await ctx.db
      .query('investmentReturns')
      .withIndex('by_user_created_at', (q) => q.eq('userId', identity.user._id))
      .order('desc')
      .take(100);

    return {
      currency: INVESTMENT_POLICY.currency,
      simulated: true as const,
      positions: positions.map((position) => ({
        id: position._id,
        productId: position.productId,
        name: position.productNameSnapshot,
        brand: position.productBrandSnapshot,
        category: position.categorySnapshot,
        principalAtomic: position.principalAtomic,
        returnRateBps: position.returnRateBps,
        frequency: position.frequency,
        returnPeriods: position.returnPeriods ?? Math.max(INVESTMENT_POLICY.defaultReturnPeriods, position.returnCount + 1),
        status: position.status,
        startedAt: position.startedAt,
        nextReturnAt: position.nextReturnAt,
        maturityAt: position.maturityAt ?? getReturnDueAt(
          position.startedAt,
          position.frequency,
          position.returnPeriods ?? Math.max(INVESTMENT_POLICY.defaultReturnPeriods, position.returnCount + 1),
        ),
        lastReturnAt: position.lastReturnAt ?? null,
        principalReturnedAt: position.principalReturnedAt ?? null,
        maturedAt: position.maturedAt ?? null,
        totalReturnsAtomic: position.totalReturnsAtomic,
        returnCount: position.returnCount,
      })),
      returns: returns.map((record) => ({
        id: record._id,
        investmentId: record.investmentId,
        periodStartAt: record.periodStartAt,
        periodEndAt: record.periodEndAt,
        principalAtomic: record.principalAtomic,
        returnRateBps: record.returnRateBps,
        frequency: record.frequency,
        returnAmountAtomic: record.returnAmountAtomic,
        createdAt: record.createdAt,
      })),
    };
  },
});

/** Create a USD_TEST investment position with an atomic ledger debit. */
export const create = mutation({
  args: {
    requestKey: v.string(),
    productId: v.id('investmentProducts'),
    amount: v.string(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    if (!isUsdSandboxEnabled()) {
      fail('The USD_TEST investment simulator is disabled.');
    }

    validateRequestKey(args.requestKey);

    let amountAtomic: string;
    try {
      amountAtomic = parseInvestmentAmount(args.amount);
    } catch (error) {
      fail(error instanceof Error ? error.message : 'Enter a valid USD amount.');
    }

    if (parseAtomic(amountAtomic) <= BigInt(0)) {
      fail('Investment amount must be greater than zero.');
    }

    const existing = await ctx.db
      .query('investments')
      .withIndex('by_user_request_key', (q) =>
        q.eq('userId', user._id).eq('requestKey', args.requestKey),
      )
      .unique();

    if (existing) {
      if (
        existing.productId !== args.productId ||
        existing.principalAtomic !== amountAtomic
      ) {
        fail('This investment request reference was reused with different details.');
      }

      return {
        ok: true as const,
        investmentId: existing._id,
        duplicate: true as const,
        status: existing.status,
      };
    }

    const product = await ctx.db.get(args.productId);

    if (!product || product.status !== 'active') {
      fail('This investment is not currently available.');
    }

    const now = Date.now();
    if (product.offeringClosesAt !== undefined && product.offeringClosesAt <= now) {
      fail('This investment offering has closed and is no longer accepting positions.');
    }

    const returnPeriods = product.returnPeriods ?? INVESTMENT_POLICY.defaultReturnPeriods;
    if (
      !Number.isSafeInteger(returnPeriods) ||
      returnPeriods < 1 ||
      returnPeriods > INVESTMENT_POLICY.maximumReturnPeriods
    ) {
      fail('This investment has an invalid return duration.');
    }

    const amount = parseAtomic(amountAtomic);

    if (
      amount < parseAtomic(product.minimumInvestmentAtomic) ||
      amount > parseAtomic(product.maximumInvestmentAtomic)
    ) {
      fail('Investment amount is outside this product minimum and maximum.');
    }

    if (product.returnRateBps <= 0) {
      fail('This investment does not have an active return schedule.');
    }

    await requireApprovedKyc(ctx, user);

    const wallet = await ctx.db
      .query('wallets')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .unique();

    if (
      !wallet ||
      wallet.status !== 'active' ||
      wallet.usdSandboxPreparedAt === undefined
    ) {
      fail('Prepare an active USD wallet before investing.');
    }

    const asset = await getUsdSandboxAsset(ctx);

    if (!asset || asset.status !== 'enabled') {
      fail('The USD_TEST wallet asset is unavailable.');
    }

    const investorAccounts = await readAccountGroup(ctx, asset._id, wallet._id);
    const platformAccounts = await readAccountGroup(ctx, asset._id);

    if (!investorAccounts || !platformAccounts) {
      fail('USD_TEST ledger accounts are unavailable.');
    }

    const available = requireAccount(investorAccounts, 'investor_available');
    const platformPayable = requireAccount(
      platformAccounts,
      'platform_settlement_payable',
    );

    if (parseAtomic(available.balanceAtomic) < amount) {
      fail('Your available USD_TEST balance is insufficient for this investment.');
    }

    const nextReturnAt = getReturnDueAt(now, product.frequency, 1);
    const maturityAt = getReturnDueAt(now, product.frequency, returnPeriods);

    const investmentId = await ctx.db.insert('investments', {
      userId: user._id,
      walletId: wallet._id,
      assetId: asset._id,
      productId: product._id,
      requestKey: args.requestKey,

      productNameSnapshot: product.name,
      productBrandSnapshot: product.brand,
      categorySnapshot: product.category,

      principalAtomic: amountAtomic,
      returnRateBps: product.returnRateBps,
      frequency: product.frequency,
      returnPeriods,

      status: 'active',
      startedAt: now,
      nextReturnAt,
      maturityAt,

      totalReturnsAtomic: '0',
      returnCount: 0,

      createdAt: now,
      updatedAt: now,
    });

    const principalPosting = await postLedgerTransaction(ctx, {
      assetId: asset._id,
      idempotencyKey: `investment-principal:${investmentId}`,
      sourceKey: `investment-position:${investmentId}`,
      entries: [
        {
          accountId: available._id,
          side: 'debit',
          amountAtomic,
        },
        {
          accountId: platformPayable._id,
          side: 'credit',
          amountAtomic,
        },
      ],
    });

    await ctx.db.patch(investmentId, {
      principalLedgerTransactionId: principalPosting.transactionId,
      updatedAt: now,
    });

    return {
      ok: true as const,
      investmentId,
      duplicate: false as const,
      status: 'active' as const,
      nextReturnAt,
    };
  },
});

/** Administrator overview of recent positions and recorded return credits. */
export const adminOverview = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getAdminIdentity(ctx);
    if (!identity) return null;

    const [positions, returns] = await Promise.all([
      ctx.db.query('investments').withIndex('by_created_at').order('desc').take(100),
      ctx.db.query('investmentReturns').withIndex('by_created_at').order('desc').take(100),
    ]);

    const [users, returnUsers, returnProducts] = await Promise.all([
      Promise.all(positions.map((position) => ctx.db.get(position.userId))),
      Promise.all(returns.map((record) => ctx.db.get(record.userId))),
      Promise.all(returns.map((record) => ctx.db.get(record.productId))),
    ]);

    const activePositions = positions.filter((position) => position.status === 'active');

    const totalPrincipalAtomic = positions.reduce(
      (sum, position) => sum + parseAtomic(position.principalAtomic),
      BigInt(0),
    );

    const totalReturnsAtomic = returns.reduce(
      (sum, record) => sum + parseAtomic(record.returnAmountAtomic),
      BigInt(0),
    );

    return {
      checkedAt: Date.now(),
      positions: positions.map((position, index) => ({
        id: position._id,
        investorEmail: users[index]?.email ?? 'Account unavailable',
        productName: position.productNameSnapshot,
        principalAtomic: position.principalAtomic,
        returnRateBps: position.returnRateBps,
        frequency: position.frequency,
        returnPeriods: position.returnPeriods ?? Math.max(INVESTMENT_POLICY.defaultReturnPeriods, position.returnCount + 1),
        status: position.status,
        totalReturnsAtomic: position.totalReturnsAtomic,
        returnCount: position.returnCount,
        startedAt: position.startedAt,
        nextReturnAt: position.nextReturnAt,
        maturityAt: position.maturityAt ?? getReturnDueAt(
          position.startedAt,
          position.frequency,
          position.returnPeriods ?? Math.max(INVESTMENT_POLICY.defaultReturnPeriods, position.returnCount + 1),
        ),
        principalReturnedAt: position.principalReturnedAt ?? null,
      })),
      recentReturns: returns.map((record, index) => ({
        id: record._id,
        investmentId: record.investmentId,
        investorEmail: returnUsers[index]?.email ?? 'Account unavailable',
        productName: returnProducts[index]?.name ?? 'Investment product',
        amountAtomic: record.returnAmountAtomic,
        periodEndAt: record.periodEndAt,
        createdAt: record.createdAt,
      })),
      summary: {
        positionsShown: positions.length,
        activePositionsShown: activePositions.length,
        totalPrincipalAtomic: totalPrincipalAtomic.toString(10),
        totalReturnsAtomic: totalReturnsAtomic.toString(10),
        returnsShown: returns.length,
      },
    };
  },
});
