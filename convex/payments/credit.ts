import type { MutationCtx } from '../_generated/server';
import type { Doc } from '../_generated/dataModel';

import { ConvexError } from 'convex/values';

import { postLedgerTransaction } from '../wallet/ledger';
import { formatAtomicAmount } from '../wallet/amounts';

import { isMockPaymentEnabled } from './mock';

import {
  requireVerifiedMockPayment,
  settlementIdentity,
  matchesSettlementIdentity,
} from './settlement_eligibility';

function fail(message: string): never {
  throw new ConvexError(message);
}

export function isMockLedgerCreditEnabled() {
  return (
    isMockPaymentEnabled() &&
    process.env.PAYMENT_DEV_LEDGER_CREDIT_ENABLED === 'true'
  );
}

/*
 * Internal accounting helper.
 *
 * Call only from the settlement reconciliation
 * mutation after validating settlement evidence.
 */
export async function creditReconciledDeposit(
  ctx: MutationCtx,
  reconciliation: Doc<'settlementReconciliations'>,
) {
  if (!isMockLedgerCreditEnabled()) {
    fail('Simulated ledger credit is disabled.');
  }

  const {
    deposit,
    asset,
    receipt,
    verification,
    platformAccounts,
    investorAccounts,
  } = await requireVerifiedMockPayment(ctx, reconciliation.depositId);

  /* VERIFY RECONCILIATION IDENTITY */

  if (
    !matchesSettlementIdentity(settlementIdentity(deposit), reconciliation) ||
    reconciliation.status !== 'reconciled' ||
    reconciliation.receiptId !== receipt._id ||
    reconciliation.verificationId !== verification._id ||
    reconciliation.feeAtomic !== '0' ||
    reconciliation.reconciliationVersion !== 1 ||
    !Number.isFinite(reconciliation.reconciledAt) ||
    reconciliation.reconciledAt < verification.verifiedAt ||
    reconciliation.reconciledAt > Date.now()
  ) {
    fail('Reconciliation identity is inconsistent.');
  }

  const indexedReconciliation = await ctx.db
    .query('settlementReconciliations')
    .withIndex('by_deposit', (q) => q.eq('depositId', deposit._id))
    .unique();

  if (indexedReconciliation?._id !== reconciliation._id) {
    fail('Reconciliation reference is inconsistent.');
  }

  /* SANDBOX ASSET RESTRICTIONS */

  if (
    asset.assetKey !== 'netro-fiat-usd-sandbox-v1' ||
    asset.symbol !== 'USD_TEST' ||
    asset.networkKey !== 'fiat-sandbox' ||
    asset.assetReference !== 'USD' ||
    asset.decimals !== 2
  ) {
    fail('Only USD_TEST accounts may receive mock credits.');
  }

  /* RESOLVE ACCOUNTING ACCOUNTS */

  const custody = platformAccounts.find(
    (account) => account.kind === 'platform_custody',
  );

  const available = investorAccounts.find(
    (account) => account.kind === 'investor_available',
  );

  if (!custody || !available) {
    fail('Required ledger accounts are missing.');
  }

  /* DETERMINISTIC CREDIT REFERENCES */

  const idempotencyKey = `mock-deposit-credit:${deposit._id}`;

  const sourceKey = `mock-settlement-credit:${reconciliation.settlementReference}`;

  const eventKey = `mock-deposit-credited:${deposit._id}`;

  const notificationTitle = 'Test deposit credited';

  const notificationMessage =
    `$${formatAtomicAmount(deposit.amountAtomic, 2)} ` +
    'was credited to your simulated USD wallet. ' +
    'This balance has no monetary or redemption value.';

  /* CHECK EXISTING ACCOUNTING RECORDS */

  const byIdempotency = await ctx.db
    .query('ledgerTransactions')
    .withIndex('by_idempotency_key', (q) =>
      q.eq('idempotencyKey', idempotencyKey),
    )
    .unique();

  const bySource = await ctx.db
    .query('ledgerTransactions')
    .withIndex('by_source_key', (q) => q.eq('sourceKey', sourceKey))
    .unique();

  const notification = await ctx.db
    .query('notifications')
    .withIndex('by_user_event', (q) =>
      q.eq('userId', deposit.userId).eq('eventKey', eventKey),
    )
    .unique();

  if (deposit.ledgerCredited) {
    // A completed credit must have all linked records.
    // Never silently recreate missing accounting data.

    if (
      !byIdempotency ||
      !bySource ||
      byIdempotency._id !== bySource._id ||
      deposit.ledgerTransactionId !== byIdempotency._id ||
      deposit.creditedAt === undefined ||
      !Number.isFinite(deposit.creditedAt) ||
      deposit.creditedAt < reconciliation.reconciledAt ||
      deposit.creditedAt > Date.now() ||
      byIdempotency.createdAt !== deposit.creditedAt ||
      !notification ||
      notification.category !== 'platform' ||
      notification.title !== notificationTitle ||
      notification.message !== notificationMessage
    ) {
      fail('Previously credited deposit is inconsistent.');
    }

    const reversal = await ctx.db
      .query('ledgerTransactions')
      .withIndex('by_reversal_of', (q) => q.eq('reversalOf', byIdempotency._id))
      .unique();

    if (reversal) {
      fail('The original deposit credit has been reversed.');
    }
  } else if (
    byIdempotency ||
    bySource ||
    notification ||
    deposit.ledgerTransactionId !== undefined ||
    deposit.creditedAt !== undefined
  ) {
    fail('Unexpected existing deposit credit records.');
  }

  /* DOUBLE-ENTRY LEDGER POSTING */

  const ledger = await postLedgerTransaction(ctx, {
    assetId: asset._id,

    idempotencyKey,
    sourceKey,

    entries: [
      {
        accountId: custody._id,
        side: 'debit',
        amountAtomic: deposit.amountAtomic,
      },
      {
        accountId: available._id,
        side: 'credit',
        amountAtomic: deposit.amountAtomic,
      },
    ],
  });

  /* IDEMPOTENT RETRY */

  if (deposit.ledgerCredited) {
    if (
      !ledger.duplicate ||
      ledger.transactionId !== deposit.ledgerTransactionId
    ) {
      fail('Existing ledger credit could not be confirmed.');
    }

    return {
      credited: false,
      ledgerCredited: true as const,
      transactionId: ledger.transactionId,
    };
  }

  if (ledger.duplicate) {
    fail('Unexpected duplicate ledger transaction.');
  }

  /* FINALIZE CREDIT */

  const transaction = await ctx.db.get(ledger.transactionId);

  if (!transaction) {
    fail('Ledger transaction could not be confirmed.');
  }

  const now = transaction.createdAt;

  await ctx.db.patch(deposit._id, {
    ledgerCredited: true,

    ledgerTransactionId: ledger.transactionId,

    creditedAt: now,
    updatedAt: now,
  });

  /* IN-APP NOTIFICATION */

  await ctx.db.insert('notifications', {
    userId: deposit.userId,

    category: 'platform',

    title: notificationTitle,
    message: notificationMessage,

    eventKey,
    createdAt: now,
  });

  return {
    credited: true,
    ledgerCredited: true as const,
    transactionId: ledger.transactionId,
  };
}
