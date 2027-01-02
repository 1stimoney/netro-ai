import {
  internalQuery,
  internalMutation,
  internalAction,
} from '../_generated/server';

import type { Id } from '../_generated/dataModel';

import { v } from 'convex/values';

import { internal } from '../_generated/api';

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
 * Process one position in one atomic Convex mutation.
 *
 * The return event, ledger transaction and next due timestamp commit
 * together. The period-specific ledger keys and indexed event check make
 * retries and overlapping scheduler invocations idempotent.
 */
export const processPosition = internalMutation({
  args: {
    investmentId: v.id('investments'),
  },

  handler: async (ctx, args) => {
    if (!isUsdSandboxEnabled()) {
      return { processed: 0, skipped: true as const };
    }

    const position = await ctx.db.get(args.investmentId);

    if (!position || position.status !== 'active') {
      return { processed: 0, skipped: true as const };
    }

    const now = Date.now();

    if (position.nextReturnAt > now) {
      return { processed: 0, skipped: true as const };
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
      return { processed: 0, skipped: true as const };
    }

    const investorAccounts = await readAccountGroup(
      ctx,
      position.assetId,
      position.walletId,
    );
    const platformAccounts = await readAccountGroup(ctx, position.assetId);

    const available = investorAccounts?.find(
      (account) => account.kind === 'investor_available',
    );
    const receivable = platformAccounts?.find(
      (account) => account.kind === 'platform_settlement_receivable',
    );

    if (!available || !receivable) {
      throw new Error('Investment return ledger accounts are unavailable.');
    }

    let nextReturnAt = position.nextReturnAt;
    let lastReturnAt = position.lastReturnAt ?? position.startedAt;
    let totalReturns = parseAtomic(position.totalReturnsAtomic);
    let returnCount = position.returnCount;
    let processed = 0;

    for (
      let index = 0;
      index < MAX_CATCH_UP_PERIODS && nextReturnAt <= now;
      index += 1
    ) {
      const periodEndAt = nextReturnAt;
      const periodKey = buildReturnPeriodKey(position._id, periodEndAt);

      const existingEvent = await ctx.db
        .query('investmentReturns')
        .withIndex('by_investment_period', (q) =>
          q
            .eq('investmentId', position._id)
            .eq('periodEndAt', periodEndAt),
        )
        .unique();

      if (existingEvent) {
        // Defensive repair for a legacy/incomplete schedule marker.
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
            {
              accountId: receivable._id,
              side: 'debit',
              amountAtomic: returnAmountAtomic,
            },
            {
              accountId: available._id,
              side: 'credit',
              amountAtomic: returnAmountAtomic,
            },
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
      nextReturnAt = getReturnDueAt(position.startedAt, position.frequency, returnCount + 1);
      processed += 1;
    }

    if (processed > 0) {
      await ctx.db.patch(position._id, {
        lastReturnAt,
        nextReturnAt,
        totalReturnsAtomic: totalReturns.toString(10),
        returnCount,
        updatedAt: now,
      });
    }

    return {
      processed,
      skipped: false as const,
      nextReturnAt,
    };
  },
});

/** Scheduled action isolates failures so one frozen wallet cannot block others. */
export const run = internalAction({
  args: {},

  handler: async (ctx) => {
    const dueIds = await ctx.runQuery(internal.investments.returns.listDue, {});

    let positionsProcessed = 0;
    let periodsProcessed = 0;
    let failures = 0;

    for (const investmentId of dueIds as Id<'investments'>[]) {
      try {
        const result = await ctx.runMutation(
          internal.investments.returns.processPosition,
          { investmentId },
        );

        if (!result.skipped && result.processed > 0) {
          positionsProcessed += 1;
          periodsProcessed += result.processed;
        }
      } catch {
        failures += 1;
      }
    }

    return {
      positionsChecked: dueIds.length,
      positionsProcessed,
      periodsProcessed,
      failures,
      checkedAt: Date.now(),
    };
  },
});
