import { internalMutation, type MutationCtx } from '../_generated/server';

import type { Doc } from '../_generated/dataModel';

import { ConvexError, v } from 'convex/values';

import { getUsdSandboxAsset } from '../wallet/usd';

import { isMockPaymentEnabled, validateMockPaymentRequest } from './mock';

type TerminalOutcome = Exclude<Doc<'deposits'>['status'], 'pending'>;

function fail(message: string): never {
  throw new ConvexError(message);
}

function requireMockEnvironment() {
  if (!isMockPaymentEnabled()) {
    fail('Mock payment verification is disabled.');
  }
}

/* IMMUTABLE PAYMENT IDENTITY */

function paymentIdentity(deposit: Doc<'deposits'>) {
  return {
    depositId: deposit._id,

    userId: deposit.userId,
    walletId: deposit.walletId,
    assetId: deposit.assetId,

    reference: deposit.reference,
    providerReference: deposit.providerReference,

    provider: deposit.provider,
    environment: deposit.environment,
    simulated: deposit.simulated,

    currency: deposit.currency,
    amountAtomic: deposit.amountAtomic,
  };
}

type PaymentIdentity = ReturnType<typeof paymentIdentity>;

function matchesIdentity(expected: PaymentIdentity, actual: PaymentIdentity) {
  return (
    expected.depositId === actual.depositId &&
    expected.userId === actual.userId &&
    expected.walletId === actual.walletId &&
    expected.assetId === actual.assetId &&
    expected.reference === actual.reference &&
    expected.providerReference === actual.providerReference &&
    expected.provider === actual.provider &&
    expected.environment === actual.environment &&
    expected.simulated === actual.simulated &&
    expected.currency === actual.currency &&
    expected.amountAtomic === actual.amountAtomic
  );
}

/* VALIDATE ORIGINAL PAYMENT */

function validateDepositIdentity(deposit: Doc<'deposits'>) {
  if (!/^[a-f0-9]{32}$/.test(deposit.requestKey)) {
    fail('Invalid deposit request key.');
  }

  const expectedReference = `dep_${deposit.userId}_${deposit.requestKey}`;

  if (
    deposit.reference !== expectedReference ||
    deposit.providerReference !== `mock:${expectedReference}` ||
    deposit.provider !== 'mock' ||
    deposit.environment !== 'sandbox' ||
    deposit.simulated !== true ||
    deposit.currency !== 'USD' ||
    deposit.paymentMethod !== 'card'
  ) {
    fail('Invalid sandbox payment identity.');
  }

  validateMockPaymentRequest({
    reference: deposit.reference,
    currency: deposit.currency,
    amountAtomic: deposit.amountAtomic,
  });

  if (
    !Number.isFinite(deposit.createdAt) ||
    !Number.isFinite(deposit.expiresAt) ||
    deposit.createdAt <= 0 ||
    deposit.expiresAt <= deposit.createdAt
  ) {
    fail('Invalid payment timestamps.');
  }
}

function validateResolution(
  deposit: Doc<'deposits'>,
  outcome: TerminalOutcome,
  resolvedAt: number,
) {
  if (
    !Number.isFinite(resolvedAt) ||
    resolvedAt < deposit.createdAt ||
    resolvedAt > Date.now()
  ) {
    fail('Invalid payment resolution timestamp.');
  }

  if (outcome === 'expired') {
    if (resolvedAt < deposit.expiresAt) {
      fail('Payment was expired prematurely.');
    }
  } else if (resolvedAt >= deposit.expiresAt) {
    fail('Payment was resolved after its deadline.');
  }
}

/* RECORD MOCK PROVIDER OUTCOME */

// Plain server helper, not a registered API endpoint.
// Call only within the atomic deposit resolution mutation.

export async function recordMockOutcome(
  ctx: MutationCtx,
  deposit: Doc<'deposits'>,
  outcome: TerminalOutcome,
  resolvedAt: number,
) {
  requireMockEnvironment();

  validateDepositIdentity(deposit);
  validateResolution(deposit, outcome, resolvedAt);

  if (deposit.status !== 'pending' || deposit.resolvedAt !== undefined) {
    fail('Only pending deposits can receive a new receipt.');
  }

  const byDeposit = await ctx.db
    .query('mockPaymentReceipts')
    .withIndex('by_deposit', (q) => q.eq('depositId', deposit._id))
    .unique();

  const byReference = await ctx.db
    .query('mockPaymentReceipts')
    .withIndex('by_provider_reference', (q) =>
      q.eq('providerReference', deposit.providerReference),
    )
    .unique();

  if (byDeposit || byReference) {
    fail('A mock payment receipt already exists.');
  }

  return await ctx.db.insert('mockPaymentReceipts', {
    ...paymentIdentity(deposit),

    outcome,
    resolvedAt,
  });
}

/* VERIFY PAYMENT AGAINST RECEIPT */

export const verify = internalMutation({
  args: {
    depositId: v.id('deposits'),
  },

  handler: async (ctx, args) => {
    requireMockEnvironment();

    const deposit = await ctx.db.get(args.depositId);

    if (!deposit) {
      fail('Deposit unavailable.');
    }

    validateDepositIdentity(deposit);

    if (deposit.status === 'pending' || deposit.resolvedAt === undefined) {
      fail('Payment does not have a terminal outcome.');
    }

    validateResolution(deposit, deposit.status, deposit.resolvedAt);

    /* CHECK ORIGINAL DEPOSIT INDEXES */

    const indexedDeposit = await ctx.db
      .query('deposits')
      .withIndex('by_reference', (q) => q.eq('reference', deposit.reference))
      .unique();

    const indexedRequest = await ctx.db
      .query('deposits')
      .withIndex('by_user_request', (q) =>
        q.eq('userId', deposit.userId).eq('requestKey', deposit.requestKey),
      )
      .unique();

    if (
      indexedDeposit?._id !== deposit._id ||
      indexedRequest?._id !== deposit._id
    ) {
      fail('Deposit identity indexes are inconsistent.');
    }

    /* VERIFY WALLET AND ASSET OWNERSHIP */

    const wallet = await ctx.db.get(deposit.walletId);

    const user = await ctx.db.get(deposit.userId);

    const asset = await getUsdSandboxAsset(ctx);

    if (
      !user ||
      !wallet ||
      wallet.userId !== deposit.userId ||
      !asset ||
      asset._id !== deposit.assetId
    ) {
      fail('Deposit ownership or asset is inconsistent.');
    }

    /* RETRIEVE SIMULATED PROVIDER RECEIPT */

    const receipt = await ctx.db
      .query('mockPaymentReceipts')
      .withIndex('by_deposit', (q) => q.eq('depositId', deposit._id))
      .unique();

    if (!receipt) {
      fail('Mock provider receipt is unavailable.');
    }

    const receiptByReference = await ctx.db
      .query('mockPaymentReceipts')
      .withIndex('by_provider_reference', (q) =>
        q.eq('providerReference', deposit.providerReference),
      )
      .unique();

    if (receiptByReference?._id !== receipt._id) {
      fail('Receipt identity is inconsistent.');
    }

    /* COMPARE ALL PAYMENT FIELDS */

    const expected = paymentIdentity(deposit);

    if (
      !matchesIdentity(expected, receipt) ||
      receipt.outcome !== deposit.status ||
      receipt.resolvedAt !== deposit.resolvedAt
    ) {
      fail('Payment and provider receipt do not match.');
    }

    /* PREVENT DUPLICATE VERIFICATION */

    const byDeposit = await ctx.db
      .query('paymentVerifications')
      .withIndex('by_deposit', (q) => q.eq('depositId', deposit._id))
      .unique();

    const byReceipt = await ctx.db
      .query('paymentVerifications')
      .withIndex('by_receipt', (q) => q.eq('receiptId', receipt._id))
      .unique();

    const byReference = await ctx.db
      .query('paymentVerifications')
      .withIndex('by_provider_reference', (q) =>
        q.eq('providerReference', deposit.providerReference),
      )
      .unique();

    const response = {
      depositId: deposit._id,

      outcome: receipt.outcome,

      simulated: true as const,

      verificationMethod: 'mock_receipt_match' as const,

      eligibleForSimulatedSettlement: receipt.outcome === 'succeeded',

      settlementVerified: false as const,
      ledgerCredited: deposit.ledgerCredited,
    };

    if (byDeposit || byReceipt || byReference) {
      if (
        !byDeposit ||
        !byReceipt ||
        !byReference ||
        byDeposit._id !== byReceipt._id ||
        byDeposit._id !== byReference._id
      ) {
        fail('Payment verification reference conflict.');
      }

      if (
        !matchesIdentity(expected, byDeposit) ||
        byDeposit.receiptId !== receipt._id ||
        byDeposit.outcome !== receipt.outcome ||
        byDeposit.resolvedAt !== receipt.resolvedAt ||
        !Number.isFinite(byDeposit.verifiedAt) ||
        byDeposit.verifiedAt < receipt.resolvedAt ||
        byDeposit.verifiedAt > Date.now()
      ) {
        fail('Existing verification is inconsistent.');
      }

      return {
        ...response,

        verificationId: byDeposit._id,
        verifiedAt: byDeposit.verifiedAt,

        created: false,
      };
    }

    /* PERSIST VERIFICATION */

    const now = Date.now();

    const verificationId = await ctx.db.insert('paymentVerifications', {
      ...expected,

      receiptId: receipt._id,

      outcome: receipt.outcome,

      verificationMethod: 'mock_receipt_match',
      verificationVersion: 1,

      resolvedAt: receipt.resolvedAt,
      verifiedAt: now,
    });

    return {
      ...response,

      verificationId,
      verifiedAt: now,

      created: true,
    };
  },
});
