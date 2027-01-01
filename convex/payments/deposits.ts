import {
  query,
  mutation,
  internalMutation,
  type QueryCtx,
} from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError, v } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { isAuthEmailAllowed } from '../auth/policy';

import { readAccountGroup } from '../wallet/accounts';

import { getUsdSandboxAsset } from '../wallet/usd';

import { parseDisplayAmount } from '../wallet/amounts';

import {
  createMockPayment,
  resolveMockPayment,
  isMockPaymentEnabled,
} from './mock';

import { depositOutcome } from './table';

/* ========================================
   DEPOSIT POLICY
======================================== */

export const DEPOSIT_POLICY = {
  currency: 'USD',

  decimals: 2,

  expiresAfterMs: 30 * 60 * 1000,

  hourlyWindowMs: 60 * 60 * 1000,

  maximumPending: 5,
  maximumHourly: 20,

  historyLimit: 30,
} as const;

function fail(message: string): never {
  throw new ConvexError(message);
}

function requirePaymentEnvironment() {
  if (!isMockPaymentEnabled()) {
    fail('Simulated deposits are disabled.');
  }
}

/* ========================================
   REQUEST VALIDATION
======================================== */

function validateRequestKey(requestKey: string) {
  if (!/^[a-f0-9]{32}$/.test(requestKey)) {
    fail('Invalid deposit request key.');
  }
}

function parseDepositAmount(amount: string) {
  try {
    return parseDisplayAmount(amount, DEPOSIT_POLICY.decimals);
  } catch {
    fail('Enter a valid USD amount with up to two decimals.');
  }
}

function buildReference(userId: Id<'users'>, requestKey: string) {
  validateRequestKey(requestKey);

  return `dep_${userId}_${requestKey}`;
}

/* ========================================
   WALLET ELIGIBILITY
======================================== */

async function requireReadyWallet(ctx: QueryCtx, user: Doc<'users'>) {
  if (
    user.role !== 'investor' ||
    user.status !== 'active' ||
    !isAuthEmailAllowed(user.email)
  ) {
    fail('Investor account is unavailable.');
  }

  if (
    !Number.isFinite(user.emailVerifiedAt) ||
    user.emailVerifiedAt <= 0 ||
    user.emailVerifiedAt > Date.now()
  ) {
    fail('A verified email address is required.');
  }

  const wallet = await ctx.db
    .query('wallets')
    .withIndex('by_user', (q) => q.eq('userId', user._id))
    .unique();

  if (!wallet || wallet.status !== 'active') {
    fail('An active USD wallet is required.');
  }

  const preparedAt = wallet.usdSandboxPreparedAt;

  if (
    preparedAt === undefined ||
    !Number.isFinite(preparedAt) ||
    preparedAt <= 0
  ) {
    fail('Prepare your USD wallet first.');
  }

  const asset = await getUsdSandboxAsset(ctx);

  if (!asset || asset.status !== 'enabled') {
    fail('The sandbox USD asset is unavailable.');
  }

  const platformAccounts = await readAccountGroup(ctx, asset._id);

  const investorAccounts = await readAccountGroup(ctx, asset._id, wallet._id);

  if (!platformAccounts || !investorAccounts) {
    fail('Wallet accounting records are unavailable.');
  }

  return {
    wallet,
    asset,
  };
}

/* ========================================
   SAFE DEPOSIT RESPONSE
======================================== */

function serializeDeposit(deposit: Doc<'deposits'>) {
  return {
    id: deposit._id,

    reference: deposit.reference,

    provider: deposit.provider,
    environment: deposit.environment,

    paymentMethod: deposit.paymentMethod,

    currency: deposit.currency,
    amountAtomic: deposit.amountAtomic,

    status: deposit.status,

    simulated: deposit.simulated,

    settlementVerified: deposit.settlementVerified,
    ledgerCredited: deposit.ledgerCredited,

    createdAt: deposit.createdAt,
    updatedAt: deposit.updatedAt,
    expiresAt: deposit.expiresAt,

    resolvedAt: deposit.resolvedAt ?? null,
  };
}

/* ========================================
   DEPOSIT LOOKUP
======================================== */

async function findByReference(ctx: QueryCtx, reference: string) {
  return await ctx.db
    .query('deposits')
    .withIndex('by_reference', (q) => q.eq('reference', reference))
    .unique();
}

/* ========================================
   CREATE DEPOSIT
======================================== */

export const create = mutation({
  args: {
    amount: v.string(),
    requestKey: v.string(),
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    requirePaymentEnvironment();

    const reference = buildReference(user._id, args.requestKey);

    const amountAtomic = parseDepositAmount(args.amount);

    // The provider validates the reference, currency
    // and permitted amount limits.

    const payment = createMockPayment({
      reference,
      currency: 'USD',
      amountAtomic,
    });

    /* IDEMPOTENCY CHECK */

    const existing = await ctx.db
      .query('deposits')
      .withIndex('by_user_request', (q) =>
        q.eq('userId', user._id).eq('requestKey', args.requestKey),
      )
      .unique();

    const byReference = await findByReference(ctx, reference);

    if (existing || byReference) {
      if (!existing || !byReference || existing._id !== byReference._id) {
        fail('Deposit reference conflict.');
      }

      if (
        existing.amountAtomic !== amountAtomic ||
        existing.reference !== reference ||
        existing.providerReference !== payment.providerReference
      ) {
        fail('Request key already belongs to another deposit.');
      }

      return {
        created: false,
        deposit: serializeDeposit(existing),
      };
    }

    /* WALLET VALIDATION */

    const { wallet, asset } = await requireReadyWallet(ctx, user);

    const now = Date.now();

    /* HOURLY REQUEST LIMIT */

    const recent = await ctx.db
      .query('deposits')
      .withIndex('by_user_created_at', (q) =>
        q
          .eq('userId', user._id)
          .gte('createdAt', now - DEPOSIT_POLICY.hourlyWindowMs),
      )
      .take(DEPOSIT_POLICY.maximumHourly);

    if (recent.length >= DEPOSIT_POLICY.maximumHourly) {
      fail('Hourly deposit request limit reached.');
    }

    /* ACTIVE PENDING DEPOSIT LIMIT */

    const pending = await ctx.db
      .query('deposits')
      .withIndex('by_user_status_expiry', (q) =>
        q.eq('userId', user._id).eq('status', 'pending').gt('expiresAt', now),
      )
      .take(DEPOSIT_POLICY.maximumPending);

    if (pending.length >= DEPOSIT_POLICY.maximumPending) {
      fail('Too many pending deposit requests.');
    }

    /* PERSIST DEPOSIT */

    const depositId = await ctx.db.insert('deposits', {
      userId: user._id,
      walletId: wallet._id,
      assetId: asset._id,

      requestKey: args.requestKey,

      reference: payment.reference,
      providerReference: payment.providerReference,

      provider: 'mock',
      environment: 'sandbox',
      simulated: true,

      paymentMethod: 'card',

      currency: 'USD',
      amountAtomic: payment.amountAtomic,

      status: 'pending',

      settlementVerified: false,
      ledgerCredited: false,

      createdAt: now,
      updatedAt: now,

      expiresAt: now + DEPOSIT_POLICY.expiresAfterMs,
    });

    const deposit = await ctx.db.get(depositId);

    if (!deposit) {
      fail('Deposit creation could not be confirmed.');
    }

    return {
      created: true,
      deposit: serializeDeposit(deposit),
    };
  },
});

/* ========================================
   RETRIEVE INDIVIDUAL DEPOSIT
======================================== */

export const get = query({
  args: {
    depositId: v.id('deposits'),
  },

  handler: async (ctx, args) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const deposit = await ctx.db.get(args.depositId);

    if (!deposit || deposit.userId !== identity.user._id) {
      return null;
    }

    return serializeDeposit(deposit);
  },
});

/* ========================================
   INVESTOR DEPOSIT HISTORY
======================================== */

export const list = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const records = await ctx.db
      .query('deposits')
      .withIndex('by_user_created_at', (q) => q.eq('userId', identity.user._id))
      .order('desc')
      .take(DEPOSIT_POLICY.historyLimit);

    return records.map(serializeDeposit);
  },
});

/* ========================================
   INTERNAL MOCK PAYMENT RESOLUTION

   Not accessible through the public client.
   Does not settle or credit financial funds.
======================================== */

export const resolve = internalMutation({
  args: {
    depositId: v.id('deposits'),

    outcome: depositOutcome,
  },

  handler: async (ctx, args) => {
    requirePaymentEnvironment();

    const deposit = await ctx.db.get(args.depositId);

    if (!deposit) {
      fail('Deposit request unavailable.');
    }

    const expectedReference = buildReference(
      deposit.userId,
      deposit.requestKey,
    );

    if (
      deposit.reference !== expectedReference ||
      deposit.providerReference !== `mock:${expectedReference}`
    ) {
      fail('Deposit identity is inconsistent.');
    }

    const indexedDeposit = await findByReference(ctx, deposit.reference);

    if (indexedDeposit?._id !== deposit._id) {
      fail('Deposit reference is inconsistent.');
    }

    // Only use the persisted payment amount and identity.
    // No outcome request can change the amount or owner.

    const payment = resolveMockPayment(
      {
        reference: deposit.reference,
        providerReference: deposit.providerReference,

        provider: deposit.provider,
        environment: deposit.environment,

        currency: deposit.currency,
        amountAtomic: deposit.amountAtomic,

        status: deposit.status,
        simulated: deposit.simulated,
      },
      args.outcome,
    );

    /* TERMINAL OUTCOME RETRY */

    if (deposit.status === payment.status) {
      return {
        changed: false,
        deposit: serializeDeposit(deposit),
      };
    }

    const now = Date.now();

    /* EXPIRATION RULES */

    if (payment.status === 'expired' && now < deposit.expiresAt) {
      fail('The deposit has not expired yet.');
    }

    if (payment.status !== 'expired' && now >= deposit.expiresAt) {
      fail('The deposit deadline has passed. Resolve it as expired.');
    }

    /* REVALIDATE BEFORE SIMULATED SUCCESS */

    if (payment.status === 'succeeded') {
      const user = await ctx.db.get(deposit.userId);

      if (!user) {
        fail('Investor account unavailable.');
      }

      const { wallet, asset } = await requireReadyWallet(ctx, user);

      if (wallet._id !== deposit.walletId || asset._id !== deposit.assetId) {
        fail('Deposit wallet or asset is inconsistent.');
      }
    }

    /* ATOMIC STATUS UPDATE */

    await ctx.db.patch(deposit._id, {
      status: payment.status,

      updatedAt: now,
      resolvedAt: now,
    });

    const updated = await ctx.db.get(deposit._id);

    if (!updated) {
      fail('Deposit resolution could not be confirmed.');
    }

    return {
      changed: true,
      deposit: serializeDeposit(updated),
    };
  },
});
