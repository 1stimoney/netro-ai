import { internalMutation, type MutationCtx } from '../_generated/server';

import type { Doc } from '../_generated/dataModel';

import { ConvexError, v } from 'convex/values';

import { validateMockPaymentRequest } from './mock';

import {
  requireSettlementEnvironment,
  requireVerifiedMockPayment,
  settlementIdentity,
  matchesSettlementIdentity,
} from './settlement_eligibility';

import { isMockLedgerCreditEnabled, creditReconciledDeposit } from './credit';

function fail(message: string): never {
  throw new ConvexError(message);
}

function validateStatement(
  providerReference: string,
  settlementReference: string,
  amountAtomic: string,
) {
  if (
    settlementReference.length > 100 ||
    !/^mock-settle:[A-Za-z0-9_-]+$/.test(settlementReference)
  ) {
    fail('Invalid mock settlement reference.');
  }

  if (!/^mock:dep_[A-Za-z0-9]+_[a-f0-9]{32}$/.test(providerReference)) {
    fail('Invalid mock provider reference.');
  }

  validateMockPaymentRequest({
    reference: providerReference.slice(5),
    currency: 'USD',
    amountAtomic,
  });
}

/* IMPORT SIMULATED SETTLEMENT STATEMENT */

export const recordStatement = internalMutation({
  args: {
    providerReference: v.string(),
    settlementReference: v.string(),
    currency: v.literal('USD'),
    amountAtomic: v.string(),
  },

  handler: async (ctx, args) => {
    requireSettlementEnvironment();

    validateStatement(
      args.providerReference,
      args.settlementReference,
      args.amountAtomic,
    );

    const bySettlement = await ctx.db
      .query('mockSettlementStatements')
      .withIndex('by_settlement_reference', (q) =>
        q.eq('settlementReference', args.settlementReference),
      )
      .unique();

    const byProvider = await ctx.db
      .query('mockSettlementStatements')
      .withIndex('by_provider_reference', (q) =>
        q.eq('providerReference', args.providerReference),
      )
      .unique();

    if (bySettlement || byProvider) {
      if (
        !bySettlement ||
        !byProvider ||
        bySettlement._id !== byProvider._id ||
        bySettlement.amountAtomic !== args.amountAtomic ||
        bySettlement.currency !== args.currency
      ) {
        fail('Mock settlement reference conflict.');
      }

      return {
        created: false,
        statementId: bySettlement._id,
        settlementReference: bySettlement.settlementReference,
        amountAtomic: bySettlement.amountAtomic,
        simulated: true as const,
      };
    }

    const statementId = await ctx.db.insert('mockSettlementStatements', {
      settlementReference: args.settlementReference,
      providerReference: args.providerReference,

      provider: 'mock',
      environment: 'sandbox',
      simulated: true,

      currency: 'USD',
      amountAtomic: args.amountAtomic,
      feeAtomic: '0',

      source: 'manual_mock_statement',
      recordedAt: Date.now(),
    });

    return {
      created: true,
      statementId,
      settlementReference: args.settlementReference,
      amountAtomic: args.amountAtomic,
      simulated: true as const,
    };
  },
});

/* FINALIZE RECONCILIATION */

async function finalizeReconciliation(
  ctx: MutationCtx,
  reconciliation: Doc<'settlementReconciliations'>,
  created: boolean,
) {
  let newlyCredited = false;

  if (isMockLedgerCreditEnabled()) {
    const credit = await creditReconciledDeposit(ctx, reconciliation);

    newlyCredited = credit.credited;
  }

  const deposit = await ctx.db.get(reconciliation.depositId);

  if (!deposit) {
    fail('Reconciled deposit is unavailable.');
  }

  return {
    created,

    depositId: deposit._id,
    statementId: reconciliation.statementId,
    reconciliationId: reconciliation._id,

    amountAtomic: reconciliation.amountAtomic,
    currency: 'USD' as const,

    status: 'reconciled' as const,
    simulated: true as const,

    simulatedSettlementReconciled: true as const,
    realSettlementVerified: false as const,

    ledgerCredited: deposit.ledgerCredited,
    newlyCredited,

    ledgerTransactionId: deposit.ledgerTransactionId ?? null,

    creditedAt: deposit.creditedAt ?? null,

    reconciledAt: reconciliation.reconciledAt,
  };
}

/* RECONCILE VERIFIED MOCK PAYMENT */

export const reconcile = internalMutation({
  args: {
    depositId: v.id('deposits'),
  },

  handler: async (ctx, args) => {
    const { deposit, receipt, verification } = await requireVerifiedMockPayment(
      ctx,
      args.depositId,
    );

    const statement = await ctx.db
      .query('mockSettlementStatements')
      .withIndex('by_provider_reference', (q) =>
        q.eq('providerReference', deposit.providerReference),
      )
      .unique();

    if (!statement) {
      fail('Mock settlement statement is unavailable.');
    }

    validateStatement(
      statement.providerReference,
      statement.settlementReference,
      statement.amountAtomic,
    );

    const statementByReference = await ctx.db
      .query('mockSettlementStatements')
      .withIndex('by_settlement_reference', (q) =>
        q.eq('settlementReference', statement.settlementReference),
      )
      .unique();

    if (
      statementByReference?._id !== statement._id ||
      statement.provider !== 'mock' ||
      statement.environment !== 'sandbox' ||
      statement.simulated !== true ||
      statement.source !== 'manual_mock_statement' ||
      statement.currency !== deposit.currency ||
      statement.providerReference !== deposit.providerReference ||
      statement.feeAtomic !== '0'
    ) {
      fail('Settlement statement identity is inconsistent.');
    }

    /* EXACT AMOUNT MATCH */

    if (
      statement.amountAtomic !== deposit.amountAtomic ||
      statement.amountAtomic !== receipt.amountAtomic ||
      statement.amountAtomic !== verification.amountAtomic
    ) {
      fail('Settlement amount does not match the verified payment.');
    }

    const now = Date.now();

    if (
      !Number.isFinite(statement.recordedAt) ||
      statement.recordedAt < receipt.resolvedAt ||
      statement.recordedAt > now
    ) {
      fail('Invalid settlement statement timestamp.');
    }

    /* DUPLICATE RECONCILIATION PROTECTION */

    const byDeposit = await ctx.db
      .query('settlementReconciliations')
      .withIndex('by_deposit', (q) => q.eq('depositId', deposit._id))
      .unique();

    const byVerification = await ctx.db
      .query('settlementReconciliations')
      .withIndex('by_verification', (q) =>
        q.eq('verificationId', verification._id),
      )
      .unique();

    const byStatement = await ctx.db
      .query('settlementReconciliations')
      .withIndex('by_statement', (q) => q.eq('statementId', statement._id))
      .unique();

    const byReference = await ctx.db
      .query('settlementReconciliations')
      .withIndex('by_settlement_reference', (q) =>
        q.eq('settlementReference', statement.settlementReference),
      )
      .unique();

    const identity = settlementIdentity(deposit);

    /* RETRY EXISTING RECONCILIATION */

    if (byDeposit || byVerification || byStatement || byReference) {
      if (
        !byDeposit ||
        !byVerification ||
        !byStatement ||
        !byReference ||
        byDeposit._id !== byVerification._id ||
        byDeposit._id !== byStatement._id ||
        byDeposit._id !== byReference._id
      ) {
        fail('Settlement reconciliation reference conflict.');
      }

      if (
        !matchesSettlementIdentity(identity, byDeposit) ||
        byDeposit.receiptId !== receipt._id ||
        byDeposit.verificationId !== verification._id ||
        byDeposit.statementId !== statement._id ||
        byDeposit.settlementReference !== statement.settlementReference ||
        byDeposit.feeAtomic !== statement.feeAtomic ||
        byDeposit.status !== 'reconciled' ||
        byDeposit.reconciliationVersion !== 1 ||
        !Number.isFinite(byDeposit.reconciledAt) ||
        byDeposit.reconciledAt < verification.verifiedAt ||
        byDeposit.reconciledAt < statement.recordedAt ||
        byDeposit.reconciledAt > now
      ) {
        fail('Existing reconciliation is inconsistent.');
      }

      return await finalizeReconciliation(ctx, byDeposit, false);
    }

    /* CREATE RECONCILIATION */

    if (
      deposit.ledgerCredited ||
      deposit.ledgerTransactionId !== undefined ||
      deposit.creditedAt !== undefined
    ) {
      fail('Unexpected existing deposit credit.');
    }

    const reconciliationId = await ctx.db.insert('settlementReconciliations', {
      ...identity,

      receiptId: receipt._id,
      verificationId: verification._id,
      statementId: statement._id,

      settlementReference: statement.settlementReference,

      feeAtomic: '0',
      status: 'reconciled',
      reconciliationVersion: 1,

      reconciledAt: now,
    });

    const reconciliation = await ctx.db.get(reconciliationId);

    if (!reconciliation) {
      fail('Reconciliation could not be confirmed.');
    }

    /* ATOMIC RECONCILIATION AND CREDIT */

    return await finalizeReconciliation(ctx, reconciliation, true);
  },
});
