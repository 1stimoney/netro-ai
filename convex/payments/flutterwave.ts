import {
  query,
  mutation,
  internalMutation,
  internalAction,
  type MutationCtx,
} from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';
import { ConvexError, v } from 'convex/values';
import { internal } from '../_generated/api';

import {
  getInvestorIdentity,
  requireInvestor,
  getAdminIdentity,
  requireAdmin,
} from '../auth/identity';
import { isAuthEmailAllowed } from '../auth/policy';

import { getUsdSandboxAsset } from '../wallet/usd';
import { readAccountGroup } from '../wallet/accounts';
import {
  parseAtomic,
  parseDisplayAmount,
  formatAtomicAmount,
} from '../wallet/amounts';
import { postLedgerTransaction } from '../wallet/ledger';

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return toHex(digest);
}

async function buildPayloadHash(amount: string, customerEmail: string, txRef: string) {
  const secretKey = process.env.FLW_SECRET_KEY;
  if (!secretKey) fail('Flutterwave secret key is unavailable.');

  const amountForInline = String(Number(amount));
  const hashedSecretKey = await sha256Hex(secretKey);
  return await sha256Hex(
    amountForInline + 'USD' + customerEmail + txRef + hashedSecretKey,
  );
}

type FlutterwaveProcessResult =
  | {
      status: 'succeeded';
      credited: boolean;
      duplicate: boolean;
      depositId: Id<'flutterwaveDeposits'>;
      ledgerTransactionId: Id<'ledgerTransactions'>;
    }
  | {
      status: 'review_required';
      credited: false;
      duplicate: false;
      depositId: Id<'flutterwaveDeposits'>;
    }
  | { status: 'succeeded'; duplicate: true }
  | { status: 'failed'; duplicate: false }
  | { status: 'pending'; transactionId: string };

const POLICY = {
  minimumAmountAtomic: '100',
  maximumAmountAtomic: '1000000',
  expiresAfterMs: 60 * 60 * 1000,
  hourlyWindowMs: 60 * 60 * 1000,
  maximumPending: 5,
  maximumHourly: 20,
  historyLimit: 30,
} as const;

function fail(message: string): never {
  throw new ConvexError(message);
}

export function isFlutterwaveSandboxEnabled(): boolean {
  const publicKey = process.env.FLW_PUBLIC_KEY ?? '';
  const secretKey = process.env.FLW_SECRET_KEY ?? '';

  return (
    process.env.AUTH_SESSION_PREVIEW_ENABLED === 'true' &&
    process.env.WALLET_DEV_PROVISIONING_ENABLED === 'true' &&
    process.env.WALLET_DEV_FIAT_ENABLED === 'true' &&
    process.env.PAYMENT_PROVIDER === 'flutterwave' &&
    process.env.PAYMENT_ENVIRONMENT === 'sandbox' &&
    process.env.PAYMENT_DEV_ENABLED === 'true' &&
    process.env.PAYMENT_LIVE_ENABLED === 'false' &&
    publicKey.startsWith('FLWPUBK_TEST-') &&
    secretKey.startsWith('FLWSECK_TEST-') &&
    Boolean(process.env.FLW_SECRET_HASH)
  );
}

function disabledReason() {
  if (
    process.env.PAYMENT_ENVIRONMENT === 'live' ||
    process.env.PAYMENT_LIVE_ENABLED === 'true'
  ) {
    return 'Live payments are disabled until production authentication, a separate real-USD ledger and USD settlement configuration are enabled.';
  }
  if (process.env.PAYMENT_PROVIDER !== 'flutterwave') {
    return 'Set PAYMENT_PROVIDER to flutterwave to enable Flutterwave checkout.';
  }
  if (!process.env.FLW_PUBLIC_KEY?.startsWith('FLWPUBK_TEST-')) {
    return 'A Flutterwave test public key is not configured.';
  }
  if (!process.env.FLW_SECRET_KEY?.startsWith('FLWSECK_TEST-')) {
    return 'A Flutterwave test secret key is not configured.';
  }
  if (!process.env.FLW_SECRET_HASH) {
    return 'The Flutterwave webhook secret hash is not configured.';
  }
  if (
    process.env.AUTH_SESSION_PREVIEW_ENABLED !== 'true' ||
    process.env.WALLET_DEV_PROVISIONING_ENABLED !== 'true' ||
    process.env.WALLET_DEV_FIAT_ENABLED !== 'true' ||
    process.env.PAYMENT_DEV_ENABLED !== 'true' ||
    process.env.PAYMENT_LIVE_ENABLED !== 'false'
  ) {
    return 'The required sandbox wallet and payment environment flags are not enabled.';
  }
  return 'Flutterwave sandbox checkout is unavailable.';
}

function parseDepositAmount(value: string) {
  let amountAtomic: string;
  try {
    amountAtomic = parseDisplayAmount(value, 2);
  } catch {
    fail('Enter a valid USD amount with up to two decimal places.');
  }

  const amount = parseAtomic(amountAtomic);
  if (
    amount < parseAtomic(POLICY.minimumAmountAtomic) ||
    amount > parseAtomic(POLICY.maximumAmountAtomic)
  ) {
    fail('Flutterwave deposits must be between $1.00 and $10,000.00.');
  }
  return amountAtomic;
}

function validateRequestKey(value: string) {
  if (!/^[a-f0-9]{32}$/.test(value)) {
    fail('Invalid deposit request key.');
  }
}

function serializeDeposit(deposit: Doc<'flutterwaveDeposits'>) {
  return {
    id: deposit._id,
    txRef: deposit.txRef,
    provider: deposit.provider,
    environment: deposit.environment,
    simulated: deposit.simulated,
    paymentMethod: deposit.paymentMethod,
    currency: deposit.currency,
    amountAtomic: deposit.amountAtomic,
    status:
      deposit.status === 'pending' && deposit.expiresAt <= Date.now()
        ? ('expired' as const)
        : deposit.status,
    paymentVerified: deposit.paymentVerified,
    ledgerCredited: deposit.ledgerCredited,
    providerTransactionId: deposit.providerTransactionId ?? null,
    flwRef: deposit.flwRef ?? null,
    paidAmountAtomic: deposit.paidAmountAtomic ?? null,
    failureReason: deposit.failureReason ?? null,
    createdAt: deposit.createdAt,
    updatedAt: deposit.updatedAt,
    expiresAt: deposit.expiresAt,
    verifiedAt: deposit.verifiedAt ?? null,
    creditedAt: deposit.creditedAt ?? null,
  };
}

async function requireReadySandboxWallet(ctx: MutationCtx, user: Doc<'users'>) {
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

  if (
    !wallet ||
    wallet.status !== 'active' ||
    wallet.usdSandboxPreparedAt === undefined
  ) {
    fail('Prepare an active USD sandbox wallet first.');
  }

  const asset = await getUsdSandboxAsset(ctx);
  if (!asset || asset.status !== 'enabled') {
    fail('The USD sandbox asset is unavailable.');
  }

  const platformAccounts = await readAccountGroup(ctx, asset._id);
  const investorAccounts = await readAccountGroup(ctx, asset._id, wallet._id);
  if (!platformAccounts || !investorAccounts) {
    fail('Wallet accounting records are unavailable.');
  }

  return { wallet, asset };
}

/* INVESTOR CHECKOUT CONFIGURATION */

export const configuration = query({
  args: {},
  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;

    const { user } = identity;
    const emailVerified =
      Number.isFinite(user.emailVerifiedAt) &&
      user.emailVerifiedAt > 0 &&
      user.emailVerifiedAt <= Date.now();
    const enabled = isFlutterwaveSandboxEnabled() && emailVerified;

    return {
      investorId: user._id,
      customerEmail: user.email,
      customerName: [user.firstName, user.lastName].filter(Boolean).join(' '),
      emailVerified,
      enabled,
      disabledReason: enabled
        ? null
        : !emailVerified
          ? 'Verify your email address before creating a deposit.'
          : disabledReason(),
      publicKey: isFlutterwaveSandboxEnabled()
        ? process.env.FLW_PUBLIC_KEY ?? null
        : null,
      provider: 'flutterwave' as const,
      environment: 'sandbox' as const,
      currency: 'USD' as const,
      simulated: true as const,
      livePaymentsEnabled: false as const,
      minimumAmountAtomic: POLICY.minimumAmountAtomic,
      maximumAmountAtomic: POLICY.maximumAmountAtomic,
    };
  },
});

/* CREATE AN IDEMPOTENT USD CHECKOUT */

export const create = mutation({
  args: {
    amount: v.string(),
    requestKey: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);
    if (!isFlutterwaveSandboxEnabled()) fail(disabledReason());

    if (
      !Number.isFinite(user.emailVerifiedAt) ||
      user.emailVerifiedAt <= 0 ||
      user.emailVerifiedAt > Date.now()
    ) {
      fail('A verified email address is required.');
    }

    validateRequestKey(args.requestKey);
    const amountAtomic = parseDepositAmount(args.amount);
    const txRef = 'netro_' + user._id + '_' + args.requestKey;

    const existing = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_user_request', (q) =>
        q.eq('userId', user._id).eq('requestKey', args.requestKey),
      )
      .unique();
    const byReference = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_tx_ref', (q) => q.eq('txRef', txRef))
      .unique();

    if (existing || byReference) {
      if (
        !existing ||
        !byReference ||
        existing._id !== byReference._id ||
        existing.amountAtomic !== amountAtomic ||
        existing.txRef !== txRef
      ) {
        fail('Deposit request reference conflict.');
      }

      const amount = formatAtomicAmount(existing.amountAtomic, 2);
      const payloadHash = await buildPayloadHash(amount, user.email, existing.txRef);
      return {
        created: false,
        deposit: serializeDeposit(existing),
        publicKey: process.env.FLW_PUBLIC_KEY!,
        amount,
        payloadHash,
        customerEmail: user.email,
        customerName: [user.firstName, user.lastName].filter(Boolean).join(' '),
      };
    }

    const { wallet, asset } = await requireReadySandboxWallet(ctx, user);
    const now = Date.now();

    const recent = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_user_created_at', (q) =>
        q.eq('userId', user._id).gte('createdAt', now - POLICY.hourlyWindowMs),
      )
      .take(POLICY.maximumHourly);
    if (recent.length >= POLICY.maximumHourly) {
      fail('Hourly deposit request limit reached.');
    }

    const pending = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_user_status_expiry', (q) =>
        q.eq('userId', user._id).eq('status', 'pending').gt('expiresAt', now),
      )
      .take(POLICY.maximumPending);
    if (pending.length >= POLICY.maximumPending) {
      fail('Too many pending Flutterwave deposits.');
    }

    const depositId = await ctx.db.insert('flutterwaveDeposits', {
      userId: user._id,
      walletId: wallet._id,
      assetId: asset._id,
      requestKey: args.requestKey,
      txRef,
      provider: 'flutterwave',
      environment: 'sandbox',
      simulated: true,
      paymentMethod: 'card',
      currency: 'USD',
      amountAtomic,
      status: 'pending',
      paymentVerified: false,
      ledgerCredited: false,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + POLICY.expiresAfterMs,
    });

    const deposit = await ctx.db.get(depositId);
    if (!deposit) fail('Deposit request could not be confirmed.');

    const amount = formatAtomicAmount(amountAtomic, 2);
    const payloadHash = await buildPayloadHash(amount, user.email, txRef);
    return {
      created: true,
      deposit: serializeDeposit(deposit),
      publicKey: process.env.FLW_PUBLIC_KEY!,
      amount,
      payloadHash,
      customerEmail: user.email,
      customerName: [user.firstName, user.lastName].filter(Boolean).join(' '),
    };
  },
});

/* INVESTOR DEPOSIT HISTORY */

export const get = query({
  args: { depositId: v.id('flutterwaveDeposits') },
  handler: async (ctx, args) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;
    const deposit = await ctx.db.get(args.depositId);
    if (!deposit || deposit.userId !== identity.user._id) return null;
    return serializeDeposit(deposit);
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;

    const records = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_user_created_at', (q) =>
        q.eq('userId', identity.user._id),
      )
      .order('desc')
      .take(POLICY.historyLimit);
    return records.map(serializeDeposit);
  },
});

/* QUEUE SERVER-SIDE VERIFICATION FROM INLINE CALLBACK */

export const requestVerification = mutation({
  args: {
    depositId: v.id('flutterwaveDeposits'),
    transactionId: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);
    if (!/^[0-9]{1,24}$/.test(args.transactionId)) {
      fail('Invalid Flutterwave transaction ID.');
    }

    const deposit = await ctx.db.get(args.depositId);
    if (!deposit || deposit.userId !== user._id) {
      fail('Deposit request is unavailable.');
    }
    if (deposit.ledgerCredited && deposit.status === 'succeeded') {
      return { queued: false, duplicate: true };
    }
    if (deposit.status !== 'pending' && deposit.status !== 'review_required') {
      return { queued: false, duplicate: true };
    }

    await ctx.scheduler.runAfter(
      0,
      internal.payments.flutterwave.processTransaction,
      {
        transactionId: args.transactionId,
        txRef: deposit.txRef,
        source: 'inline_callback',
      },
    );
    return { queued: true, duplicate: false };
  },
});

/* PROVIDER TRANSACTION VERIFICATION */

export const processTransaction = internalAction({
  args: {
    transactionId: v.string(),
    txRef: v.string(),
    source: v.union(v.literal('inline_callback'), v.literal('webhook'), v.literal('admin_recheck')),
  },
  handler: async (ctx, args): Promise<FlutterwaveProcessResult> => {
    if (!isFlutterwaveSandboxEnabled()) {
      fail('Flutterwave sandbox verification is disabled.');
    }
    if (
      !/^[0-9]{1,24}$/.test(args.transactionId) ||
      !/^netro_[A-Za-z0-9]+_[a-f0-9]{32}$/.test(args.txRef)
    ) {
      fail('Invalid Flutterwave verification reference.');
    }

    const response = await fetch(
      'https://api.flutterwave.com/v3/transactions/' +
        encodeURIComponent(args.transactionId) +
        '/verify',
      {
        method: 'GET',
        headers: {
          Authorization: 'Bearer ' + process.env.FLW_SECRET_KEY,
          Accept: 'application/json',
        },
        cache: 'no-store',
      },
    );
    if (!response.ok) {
      throw new Error('Flutterwave transaction verification request failed.');
    }

    const payload = (await response.json()) as {
      status?: string;
      data?: {
        id?: string | number;
        tx_ref?: string;
        status?: string;
        currency?: string;
        amount?: string | number;
        flw_ref?: string;
        created_at?: string;
      };
    };
    const transaction = payload.data;
    if (payload.status !== 'success' || !transaction) {
      throw new Error('Flutterwave did not return a verifiable transaction.');
    }
    if (
      String(transaction.id) !== args.transactionId ||
      transaction.tx_ref !== args.txRef
    ) {
      fail('Flutterwave transaction reference does not match the deposit.');
    }

    if (transaction.status === 'successful') {
      let paidAmountAtomic = '0';
      try {
        paidAmountAtomic = parseDisplayAmount(String(transaction.amount), 2);
      } catch {
        // Invalid provider amounts are retained for review and never credited.
      }
      const providerCreatedAt =
        typeof transaction.created_at === 'string'
          ? Date.parse(transaction.created_at)
          : undefined;

      return await ctx.runMutation(
        internal.payments.flutterwave.recordVerifiedPayment,
        {
          transactionId: args.transactionId,
          txRef: args.txRef,
          currency: transaction.currency ?? '',
          paidAmountAtomic,
          flwRef: transaction.flw_ref ?? '',
          providerCreatedAt:
            providerCreatedAt !== undefined && Number.isFinite(providerCreatedAt)
              ? providerCreatedAt
              : undefined,
          verifiedAt: Date.now(),
          source: args.source,
        },
      );
    }

    if (transaction.status === 'failed' || transaction.status === 'cancelled') {
      return await ctx.runMutation(
        internal.payments.flutterwave.recordFailedPayment,
        {
          transactionId: args.transactionId,
          txRef: args.txRef,
          failureReason: 'Flutterwave transaction status: ' + transaction.status,
          verifiedAt: Date.now(),
          source: args.source,
        },
      );
    }

    return { status: 'pending' as const, transactionId: args.transactionId };
  },
});

/* ATOMIC, IDEMPOTENT LEDGER CREDIT AFTER PROVIDER VERIFICATION */

export const recordVerifiedPayment = internalMutation({
  args: {
    transactionId: v.string(),
    txRef: v.string(),
    currency: v.string(),
    paidAmountAtomic: v.string(),
    flwRef: v.string(),
    providerCreatedAt: v.optional(v.number()),
    verifiedAt: v.number(),
    source: v.union(v.literal('inline_callback'), v.literal('webhook'), v.literal('admin_recheck')),
  },
  handler: async (ctx, args) => {
    if (!isFlutterwaveSandboxEnabled()) {
      fail('Flutterwave sandbox settlement is disabled.');
    }

    const deposit = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_tx_ref', (q) => q.eq('txRef', args.txRef))
      .unique();
    if (!deposit) fail('Matching Flutterwave deposit was not found.');

    if (
      deposit.provider !== 'flutterwave' ||
      deposit.environment !== 'sandbox' ||
      deposit.simulated !== true ||
      deposit.currency !== 'USD' ||
      deposit.txRef !== args.txRef
    ) {
      fail('Flutterwave deposit identity is inconsistent.');
    }

    const byTransaction = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_provider_transaction_id', (q) =>
        q.eq('providerTransactionId', args.transactionId),
      )
      .unique();
    if (byTransaction && byTransaction._id !== deposit._id) {
      fail('Flutterwave transaction ID is already linked to another deposit.');
    }
    if (
      deposit.providerTransactionId !== undefined &&
      deposit.providerTransactionId !== args.transactionId
    ) {
      fail('A different Flutterwave transaction is already linked to this deposit.');
    }
    if (
      !Number.isFinite(args.verifiedAt) ||
      args.verifiedAt <= 0 ||
      args.verifiedAt > Date.now()
    ) {
      fail('Invalid Flutterwave verification timestamp.');
    }

    if (deposit.ledgerCredited) {
      const ledger = await ctx.db
        .query('ledgerTransactions')
        .withIndex('by_idempotency_key', (q) =>
          q.eq('idempotencyKey', 'flutterwave-deposit-credit:' + deposit._id),
        )
        .unique();
      const bySource = await ctx.db
        .query('ledgerTransactions')
        .withIndex('by_source_key', (q) =>
          q.eq('sourceKey', 'flutterwave-payment:' + args.transactionId),
        )
        .unique();

      if (
        deposit.status !== 'succeeded' ||
        !deposit.paymentVerified ||
        args.currency !== 'USD' ||
        args.paidAmountAtomic !== deposit.amountAtomic ||
        deposit.paidAmountAtomic !== args.paidAmountAtomic ||
        deposit.providerTransactionId !== args.transactionId ||
        deposit.flwRef !== (args.flwRef || undefined) ||
        (args.providerCreatedAt !== undefined &&
          deposit.providerCreatedAt !== args.providerCreatedAt) ||
        !ledger ||
        !bySource ||
        ledger._id !== bySource._id ||
        deposit.ledgerTransactionId !== ledger._id ||
        deposit.creditedAt === undefined
      ) {
        fail('Previously credited Flutterwave deposit is inconsistent.');
      }
      return {
        status: 'succeeded' as const,
        credited: false,
        duplicate: true,
        depositId: deposit._id,
        ledgerTransactionId: ledger._id,
      };
    }

    const mismatch =
      args.currency !== 'USD' ||
      args.paidAmountAtomic !== deposit.amountAtomic ||
      (args.providerCreatedAt !== undefined
        ? !Number.isFinite(args.providerCreatedAt) ||
          args.providerCreatedAt < deposit.createdAt ||
          args.providerCreatedAt > deposit.expiresAt
        : args.verifiedAt > deposit.expiresAt);

    if (
      mismatch ||
      (deposit.status !== 'pending' && deposit.status !== 'review_required')
    ) {
      await ctx.db.patch(deposit._id, {
        status: 'review_required',
        paymentVerified: true,
        providerTransactionId: args.transactionId,
        flwRef: args.flwRef || undefined,
        paidAmountAtomic: args.paidAmountAtomic,
        providerCreatedAt: args.providerCreatedAt,
        verifiedAt: args.verifiedAt,
        verificationSource: args.source,
        failureReason: mismatch
          ? 'Verified transaction currency, amount or creation time does not match the requested deposit.'
          : 'The deposit is no longer pending and requires manual review.',
        updatedAt: Date.now(),
      });
      return {
        status: 'review_required' as const,
        credited: false,
        duplicate: false,
        depositId: deposit._id,
      };
    }

    const user = await ctx.db.get(deposit.userId);
    const wallet = await ctx.db.get(deposit.walletId);
    const asset = await getUsdSandboxAsset(ctx);

    if (
      !user ||
      user.role !== 'investor' ||
      user.status !== 'active' ||
      !isAuthEmailAllowed(user.email) ||
      !wallet ||
      wallet.userId !== user._id ||
      wallet.status !== 'active' ||
      wallet.usdSandboxPreparedAt === undefined ||
      !asset ||
      asset.status !== 'enabled' ||
      asset._id !== deposit.assetId
    ) {
      await ctx.db.patch(deposit._id, {
        status: 'review_required',
        paymentVerified: true,
        providerTransactionId: args.transactionId,
        flwRef: args.flwRef || undefined,
        paidAmountAtomic: args.paidAmountAtomic,
        providerCreatedAt: args.providerCreatedAt,
        verifiedAt: args.verifiedAt,
        verificationSource: args.source,
        failureReason: 'The investor, wallet or USD sandbox asset is no longer eligible for automatic credit.',
        updatedAt: Date.now(),
      });
      return {
        status: 'review_required' as const,
        credited: false,
        duplicate: false,
        depositId: deposit._id,
      };
    }

    const platformAccounts = await readAccountGroup(ctx, asset._id);
    const investorAccounts = await readAccountGroup(ctx, asset._id, wallet._id);
    const custody = platformAccounts?.find(
      (account) => account.kind === 'platform_custody',
    );
    const available = investorAccounts?.find(
      (account) => account.kind === 'investor_available',
    );
    if (!custody || !available) {
      fail('Required USD sandbox ledger accounts are unavailable.');
    }

    const idempotencyKey = 'flutterwave-deposit-credit:' + deposit._id;
    const sourceKey = 'flutterwave-payment:' + args.transactionId;
    const eventKey = 'flutterwave-deposit-credited:' + deposit._id;

    const existingByIdempotency = await ctx.db
      .query('ledgerTransactions')
      .withIndex('by_idempotency_key', (q) =>
        q.eq('idempotencyKey', idempotencyKey),
      )
      .unique();
    const existingBySource = await ctx.db
      .query('ledgerTransactions')
      .withIndex('by_source_key', (q) => q.eq('sourceKey', sourceKey))
      .unique();
    const existingNotification = await ctx.db
      .query('notifications')
      .withIndex('by_user_event', (q) =>
        q.eq('userId', deposit.userId).eq('eventKey', eventKey),
      )
      .unique();

    if (existingByIdempotency || existingBySource || existingNotification) {
      fail('Unexpected pre-existing Flutterwave ledger credit records.');
    }

    const ledger = await postLedgerTransaction(ctx, {
      assetId: asset._id,
      idempotencyKey,
      sourceKey,
      entries: [
        { accountId: custody._id, side: 'debit', amountAtomic: deposit.amountAtomic },
        { accountId: available._id, side: 'credit', amountAtomic: deposit.amountAtomic },
      ],
    });
    if (ledger.duplicate) {
      fail('Unexpected duplicate Flutterwave ledger transaction.');
    }

    const transaction = await ctx.db.get(ledger.transactionId);
    if (!transaction) fail('Flutterwave ledger transaction could not be confirmed.');

    const creditedAt = transaction.createdAt;
    await ctx.db.patch(deposit._id, {
      status: 'succeeded',
      paymentVerified: true,
      ledgerCredited: true,
      providerTransactionId: args.transactionId,
      flwRef: args.flwRef || undefined,
      paidAmountAtomic: args.paidAmountAtomic,
      providerCreatedAt: args.providerCreatedAt,
      ledgerTransactionId: ledger.transactionId,
      verifiedAt: args.verifiedAt,
      creditedAt,
      verificationSource: args.source,
      failureReason: undefined,
      updatedAt: creditedAt,
    });

    await ctx.db.insert('notifications', {
      userId: deposit.userId,
      category: 'platform',
      title: 'USD deposit credited',
      message:
        '$' + formatAtomicAmount(deposit.amountAtomic, 2) +
        ' was credited to your USD sandbox wallet after Flutterwave verification.',
      eventKey,
      createdAt: creditedAt,
    });

    return {
      status: 'succeeded' as const,
      credited: true,
      duplicate: false,
      depositId: deposit._id,
      ledgerTransactionId: ledger.transactionId,
    };
  },
});

/* RECORD A VERIFIED FAILED TRANSACTION */

export const recordFailedPayment = internalMutation({
  args: {
    transactionId: v.string(),
    txRef: v.string(),
    failureReason: v.string(),
    verifiedAt: v.number(),
    source: v.union(v.literal('inline_callback'), v.literal('webhook'), v.literal('admin_recheck')),
  },
  handler: async (ctx, args) => {
    if (!isFlutterwaveSandboxEnabled()) {
      fail('Flutterwave sandbox verification is disabled.');
    }

    const deposit = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_tx_ref', (q) => q.eq('txRef', args.txRef))
      .unique();
    if (!deposit) fail('Matching Flutterwave deposit was not found.');
    if (deposit.ledgerCredited || deposit.status === 'succeeded') {
      return { status: 'succeeded' as const, duplicate: true };
    }

    const byTransaction = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_provider_transaction_id', (q) =>
        q.eq('providerTransactionId', args.transactionId),
      )
      .unique();
    if (byTransaction && byTransaction._id !== deposit._id) {
      fail('Flutterwave transaction ID is already linked to another deposit.');
    }
    if (
      deposit.providerTransactionId !== undefined &&
      deposit.providerTransactionId !== args.transactionId
    ) {
      fail('A different Flutterwave transaction is already linked to this deposit.');
    }
    if (
      !Number.isFinite(args.verifiedAt) ||
      args.verifiedAt <= 0 ||
      args.verifiedAt > Date.now()
    ) {
      fail('Invalid Flutterwave verification timestamp.');
    }

    await ctx.db.patch(deposit._id, {
      status: 'failed',
      paymentVerified: false,
      providerTransactionId: args.transactionId,
      failureReason: args.failureReason.slice(0, 500),
      verifiedAt: args.verifiedAt,
      verificationSource: args.source,
      updatedAt: Date.now(),
    });
    return { status: 'failed' as const, duplicate: false };
  },
});

/* ADMIN-INITIATED SERVER-SIDE RECHECK */

export const adminRequestVerification = mutation({
  args: {
    depositId: v.id('flutterwaveDeposits'),
    transactionId: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    if (!isFlutterwaveSandboxEnabled()) {
      fail('Flutterwave sandbox verification is disabled.');
    }
    if (!/^[0-9]{1,24}$/.test(args.transactionId)) {
      fail('Enter a valid Flutterwave transaction ID.');
    }

    const deposit = await ctx.db.get(args.depositId);
    if (!deposit) fail('Deposit request is unavailable.');
    if (deposit.status !== 'pending' && deposit.status !== 'review_required') {
      fail('Only pending or review-required deposits can be reverified.');
    }
    if (
      deposit.providerTransactionId !== undefined &&
      deposit.providerTransactionId !== args.transactionId
    ) {
      fail('A different Flutterwave transaction is already linked to this deposit.');
    }

    await ctx.scheduler.runAfter(
      0,
      internal.payments.flutterwave.processTransaction,
      {
        transactionId: args.transactionId,
        txRef: deposit.txRef,
        source: 'admin_recheck',
      },
    );
    return { queued: true };
  },
});

/* ADMIN DEPOSIT MONITORING */

export const adminList = query({
  args: {
    status: v.optional(
      v.union(
        v.literal('all'),
        v.literal('pending'),
        v.literal('succeeded'),
        v.literal('failed'),
        v.literal('expired'),
        v.literal('review_required'),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const identity = await getAdminIdentity(ctx);
    if (!identity) return null;

    const records = await ctx.db
      .query('flutterwaveDeposits')
      .withIndex('by_created_at')
      .order('desc')
      .take(100);
    const mapped = await Promise.all(
      records.map(async (deposit) => {
        const investor = await ctx.db.get(deposit.userId);
        return {
          ...serializeDeposit(deposit),
          investor: investor
            ? {
                id: investor._id,
                name:
                  [investor.firstName, investor.lastName]
                    .filter(Boolean)
                    .join(' ') || investor.email,
                email: investor.email,
                accountStatus: investor.status,
              }
            : null,
        };
      }),
    );

    const deposits =
      !args.status || args.status === 'all'
        ? mapped
        : mapped.filter((deposit) => deposit.status === args.status);

    return { deposits, checkedAt: Date.now() };
  },
});
