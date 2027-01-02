import { internalQuery, internalMutation } from '../_generated/server';

import { v } from 'convex/values';

import { readAccountGroup } from '../wallet/accounts';
import { isUsdSandboxEnabled } from '../wallet/usd';
import { parseAtomic } from '../wallet/amounts';
import { postLedgerTransaction } from '../wallet/ledger';

import {
  INVESTMENT_POLICY,
  getReturnDueAt,
  buildReturnPeriodKey,
  calculateReturnAmountAtomic,
} from './policy';

const RETURN_BATCH_SIZE = INVESTMENT_POLICY.dueBatchSize;
const MAX_CATCH_UP_PERIODS = INVESTMENT_POLICY.maximumCatchUpPeriods;

/** Internal scheduler query. Never exposed to investor clients. */
export const listDue = internalQuery({
  args: {},

  handler: async (ctx) => {
    if (!isUsdSandboxEnabled()) return [];

    const now = Date.now();
    const due = await ctx.db
      .query('investments')
      .withIndex('by_status_next_return_at', (q) =>
        q.eq('status', 'active').lte('nextReturnAt', now),
      )
      .order('asc')
      .take(RETURN_BATCH_SIZE);

    return due.map((position) => position._id);
  },
});

/**
 * One mutation posts each due return and, on the final period, repays the
 * original principal. The return, repayment and completed status commit
 * atomically; deterministic ledger keys make retries idempotent.
 */
export const processPosition = internalMutation({
  args: {
    investmentId: v.id('investments'),
  },

  handler: async (ctx, args) => {
    if (!isUsdSandboxEnabled()) {
      return { processed: 0, skipped: true as const, completed: false as const };
    }

    const position = await ctx.db.get(args.investmentId);
    if (!position || position.status !== 'active') {
      return { processed: 0, skipped: true as const, completed: false as const };
    }

    const now = Date.now();
    if (position.nextReturnAt > now) {
      return { processed: 0, skipped: true as const, completed: false as const };
    }

    const wallet = await ctx.db.get(position.walletId);
    const owner = await ctx.db.get(position.userId);
    if (
      !wallet ||
      wallet.status !== 'active' ||
      !owner ||
      owner.status !== 'active' ||
      owner.role !== 'investor'
    ) {
      return { processed: 0, skipped: true as const, completed: false as const };
    }

    const investorAccounts = await readAccountGroup(ctx, position.assetId, position.walletId);
    const platformAccounts = await readAccountGroup(ctx, position.assetId);
    const available = investorAccounts?.find((account) => account.kind === 'investor_available');
    const receivable = platformAccounts?.find((account) => account.kind === 'platform_settlement_receivable');
    const payable = platformAccounts?.find((account) => account.kind === 'platform_settlement_payable');

    if (!available || !receivable) {
      throw new Error('Investment return ledger accounts are unavailable.');
    }

    const returnPeriods = position.returnPeriods ?? Math.max(
      INVESTMENT_POLICY.defaultReturnPeriods,
      position.returnCount + 1,
    );
    const maturityAt = position.maturityAt ?? getReturnDueAt(
      position.startedAt,
      position.frequency,
      returnPeriods,
    );

    let nextReturnAt = position.nextReturnAt;
    let lastReturnAt = position.lastReturnAt ?? position.startedAt;
    let totalReturns = parseAtomic(position.totalReturnsAtomic);
    let returnCount = position.returnCount;
    let processed = 0;
    let completed = false;
    let principalReturnTransactionId = position.principalReturnLedgerTransactionId;

    const repayPrincipal = async () => {
      if (!payable) {
        throw new Error('Investment principal repayment ledger account is unavailable.');
      }
      const posting = await postLedgerTransaction(ctx, {
        assetId: position.assetId,
        idempotencyKey: `investment-principal-return:${position._id}`,
        sourceKey: `investment-principal-repayment:${position._id}`,
        entries: [
          { accountId: payable._id, side: 'debit', amountAtomic: position.principalAtomic },
          { accountId: available._id, side: 'credit', amountAtomic: position.principalAtomic },
        ],
      });
      principalReturnTransactionId = posting.transactionId;
      completed = true;
    };

    // Repair an active legacy record whose scheduled returns were already
    // fully recorded but whose principal settlement marker was not written.
    if (returnCount >= returnPeriods) {
      await repayPrincipal();
    }

    for (
      let index = 0;
      !completed && index < MAX_CATCH_UP_PERIODS && nextReturnAt <= now && returnCount < returnPeriods;
      index += 1
    ) {
      const periodEndAt = nextReturnAt;
      const periodKey = buildReturnPeriodKey(position._id, periodEndAt);
      const existingEvent = await ctx.db
        .query('investmentReturns')
        .withIndex('by_investment_period', (q) =>
          q.eq('investmentId', position._id).eq('periodEndAt', periodEndAt),
        )
        .unique();

      if (existingEvent) {
        // Defensive repair for a legacy schedule marker; the indexed period
        // record is the source of truth and its ledger transaction is unique.
        totalReturns += parseAtomic(existingEvent.returnAmountAtomic);
        returnCount += 1;
      } else {
        const returnAmountAtomic = calculateReturnAmountAtomic(
          position.principalAtomic,
          position.returnRateBps,
        );
        const ledger = await postLedgerTransaction(ctx, {
          assetId: position.assetId,
          idempotencyKey: periodKey,
          sourceKey: `investment-return-period:${position._id}:${periodEndAt}`,
          entries: [
            { accountId: receivable._id, side: 'debit', amountAtomic: returnAmountAtomic },
            { accountId: available._id, side: 'credit', amountAtomic: returnAmountAtomic },
          ],
        });

        await ctx.db.insert('investmentReturns', {
          investmentId: position._id,
          userId: position.userId,
          productId: position.productId,
          periodKey,
          periodStartAt: lastReturnAt,
          periodEndAt,
          principalAtomic: position.principalAtomic,
          returnRateBps: position.returnRateBps,
          frequency: position.frequency,
          returnAmountAtomic,
          ledgerTransactionId: ledger.transactionId,
          createdAt: now,
        });

        totalReturns += parseAtomic(returnAmountAtomic);
        returnCount += 1;
      }

      lastReturnAt = periodEndAt;
      processed += 1;

      if (returnCount >= returnPeriods) {
        // The final return and principal repayment are in the same Convex
        // mutation, so neither can commit without the other.
        await repayPrincipal();
        nextReturnAt = maturityAt;
        break;
      }

      nextReturnAt = getReturnDueAt(position.startedAt, position.frequency, returnCount + 1);
    }

    if (processed > 0 || completed) {
      await ctx.db.patch(position._id, {
        returnPeriods,
        maturityAt,
        lastReturnAt,
        nextReturnAt,
        totalReturnsAtomic: totalReturns.toString(10),
        returnCount,
        ...(completed
          ? {
              status: 'completed' as const,
              principalReturnLedgerTransactionId: principalReturnTransactionId,
              principalReturnedAt: now,
              maturedAt: now,
            }
          : {}),
        updatedAt: now,
      });
    }

    return {
      processed,
      skipped: false as const,
      completed,
      nextReturnAt,
    };
  },
});
