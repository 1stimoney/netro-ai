import { query } from './_generated/server';
import { v } from 'convex/values';

/* ========================================
   NETRO AI — BACKEND HEALTH CHECK
======================================== */

export const check = query({
  args: {},

  returns: v.object({
    status: v.literal('online'),
    service: v.string(),
    message: v.string(),
  }),

  handler: async () => {
    return {
      status: 'online' as const,
      service: 'Netro AI Backend',
      message: 'Convex backend connection established.',
    };
  },
});
