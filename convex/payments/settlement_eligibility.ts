import type { QueryCtx } from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError } from 'convex/values';

import { isAuthEmailAllowed } from '../auth/policy';

import { readAccountGroup } from '../wallet/accounts';

import { getUsdSandboxAsset } from '../wallet/usd';

import { isMockPaymentEnabled, validateMockPaymentRequest } from './mock';

function fail(message: string): never {
  throw new ConvexError(message);
}

export function requireSettlementEnvironment() {
  if (!isMockPaymentEnabled()) {
    fail('Simulated settlement is disabled.');
  }
}

/* PAYMENT IDENTITY */

export function settlementIdentity(deposit: Doc<'deposits'>) {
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

type SettlementIdentity = ReturnType<typeof settlementIdentity>;

export function matchesSettlementIdentity(
  expected: SettlementIdentity,
  actual: SettlementIdentity,
) {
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

/* REQUIRE VERIFIED SUCCESSFUL PAYMENT */

export async function requireVerifiedMockPayment(
  ctx: QueryCtx,
  depositId: Id<'deposits'>,
) {
  requireSettlementEnvironment();

  const deposit = await ctx.db.get(depositId);

  if (!deposit || deposit.status !== 'succeeded') {
    fail('A successful simulated payment is required.');
  }

  const now = Date.now();

  const expectedReference = `dep_${deposit.userId}_${deposit.requestKey}`;

  if (
    !/^[a-f0-9]{32}$/.test(deposit.requestKey) ||
    deposit.reference !== expectedReference ||
    deposit.providerReference !== `mock:${expectedReference}` ||
    deposit.provider !== 'mock' ||
    deposit.environment !== 'sandbox' ||
    deposit.simulated !== true ||
    deposit.currency !== 'USD' ||
    deposit.paymentMethod !== 'card'
  ) {
    fail('Deposit identity is inconsistent.');
  }

  validateMockPaymentRequest({
    reference: deposit.reference,
    currency: deposit.currency,
    amountAtomic: deposit.amountAtomic,
  });

  const resolvedAt = deposit.resolvedAt;

  if (
    resolvedAt === undefined ||
    !Number.isFinite(resolvedAt) ||
    !Number.isFinite(deposit.createdAt) ||
    !Number.isFinite(deposit.expiresAt) ||
    deposit.createdAt <= 0 ||
    resolvedAt < deposit.createdAt ||
    resolvedAt >= deposit.expiresAt ||
    resolvedAt > now
  ) {
    fail('Invalid payment resolution timestamps.');
  }

  /* ORIGINAL DEPOSIT INDEXES */

  const byReference = await ctx.db
    .query('deposits')
    .withIndex('by_reference', (q) => q.eq('reference', deposit.reference))
    .unique();

  const byRequest = await ctx.db
    .query('deposits')
    .withIndex('by_user_request', (q) =>
      q.eq('userId', deposit.userId).eq('requestKey', deposit.requestKey),
    )
    .unique();

  if (byReference?._id !== deposit._id || byRequest?._id !== deposit._id) {
    fail('Deposit reference conflict.');
  }

  /* PAYMENT RECEIPT */

  const receipt = await ctx.db
    .query('mockPaymentReceipts')
    .withIndex('by_deposit', (q) => q.eq('depositId', deposit._id))
    .unique();

  const receiptByReference = await ctx.db
    .query('mockPaymentReceipts')
    .withIndex('by_provider_reference', (q) =>
      q.eq('providerReference', deposit.providerReference),
    )
    .unique();

  const expected = settlementIdentity(deposit);

  if (
    !receipt ||
    receiptByReference?._id !== receipt._id ||
    !matchesSettlementIdentity(expected, receipt) ||
    receipt.outcome !== 'succeeded' ||
    receipt.resolvedAt !== resolvedAt
  ) {
    fail('A matching successful payment receipt is required.');
  }

  /* VERIFICATION RECORD */

  const verification = await ctx.db
    .query('paymentVerifications')
    .withIndex('by_deposit', (q) => q.eq('depositId', deposit._id))
    .unique();

  const verificationByReceipt = await ctx.db
    .query('paymentVerifications')
    .withIndex('by_receipt', (q) => q.eq('receiptId', receipt._id))
    .unique();

  const verificationByReference = await ctx.db
    .query('paymentVerifications')
    .withIndex('by_provider_reference', (q) =>
      q.eq('providerReference', deposit.providerReference),
    )
    .unique();

  if (
    !verification ||
    verificationByReceipt?._id !== verification._id ||
    verificationByReference?._id !== verification._id ||
    !matchesSettlementIdentity(expected, verification) ||
    verification.receiptId !== receipt._id ||
    verification.outcome !== 'succeeded' ||
    verification.resolvedAt !== resolvedAt ||
    verification.verificationMethod !== 'mock_receipt_match' ||
    verification.verificationVersion !== 1 ||
    !Number.isFinite(verification.verifiedAt) ||
    verification.verifiedAt < resolvedAt ||
    verification.verifiedAt > now
  ) {
    fail('A valid payment verification is required.');
  }

  /* INVESTOR ELIGIBILITY */

  const user = await ctx.db.get(deposit.userId);

  if (
    !user ||
    user.role !== 'investor' ||
    user.status !== 'active' ||
    !isAuthEmailAllowed(user.email) ||
    !Number.isFinite(user.emailVerifiedAt) ||
    user.emailVerifiedAt <= 0 ||
    user.emailVerifiedAt > now
  ) {
    fail('Investor account is unavailable.');
  }

  /* WALLET ELIGIBILITY */

  const wallet = await ctx.db.get(deposit.walletId);

  const indexedWallet = await ctx.db
    .query('wallets')
    .withIndex('by_user', (q) => q.eq('userId', deposit.userId))
    .unique();

  if (
    !wallet ||
    wallet.userId !== user._id ||
    indexedWallet?._id !== wallet._id ||
    wallet.status !== 'active' ||
    wallet.usdSandboxPreparedAt === undefined ||
    !Number.isFinite(wallet.usdSandboxPreparedAt) ||
    wallet.usdSandboxPreparedAt <= 0
  ) {
    fail('An active USD wallet is required.');
  }

  /* ASSET AND ACCOUNT ELIGIBILITY */

  const asset = await getUsdSandboxAsset(ctx);

  if (!asset || asset.status !== 'enabled' || asset._id !== deposit.assetId) {
    fail('Sandbox USD asset is unavailable.');
  }

  const platformAccounts = await readAccountGroup(ctx, asset._id);

  const investorAccounts = await readAccountGroup(ctx, asset._id, wallet._id);

  if (!platformAccounts || !investorAccounts) {
    fail('Wallet accounting records are unavailable.');
  }

  return {
    deposit,
    receipt,
    verification,
    user,
    wallet,
    asset,
    platformAccounts,
    investorAccounts,
  };
}
