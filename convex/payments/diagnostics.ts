import { internalQuery } from '../_generated/server';

import { v } from 'convex/values';

import { createMockPayment, resolveMockPayment } from './mock';

/* ========================================
   INTERNAL PAYMENT DIAGNOSTICS

   Development testing only.

   This function does not create deposit records,
   process real cards or modify wallet balances.
======================================== */

export const simulate = internalQuery({
  args: {
    reference: v.string(),

    amountAtomic: v.string(),

    outcome: v.union(
      v.literal('pending'),
      v.literal('succeeded'),
      v.literal('declined'),
      v.literal('cancelled'),
      v.literal('expired'),
    ),
  },

  handler: async (_ctx, args) => {
    const initial = createMockPayment({
      reference: args.reference,

      currency: 'USD',

      amountAtomic: args.amountAtomic,
    });

    const result = resolveMockPayment(initial, args.outcome);

    return {
      developmentOnly: true as const,

      simulated: true as const,

      settlementVerified: false as const,

      initial,
      result,
    };
  },
});
