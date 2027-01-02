import { internalAction } from '../_generated/server';
import type { Id } from '../_generated/dataModel';
import { internal } from '../_generated/api';

/** Scheduled action isolates failures so one frozen wallet cannot block others. */
export const run = internalAction({
  args: {},

  handler: async (ctx) => {
    const dueIds: Id<'investments'>[] = await ctx.runQuery(
      internal.investments.returns.listDue,
      {},
    );

    let positionsProcessed = 0;
    let periodsProcessed = 0;
    let failures = 0;

    for (const investmentId of dueIds) {
      try {
        const result = await ctx.runMutation(
          internal.investments.returns.processPosition,
          { investmentId },
        );

        if (!result.skipped && (result.processed > 0 || result.completed)) {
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
