import { cronJobs } from 'convex/server';

import { internal } from './_generated/api';

/* ========================================
   NETRO AI — SCHEDULED BACKEND TASKS
======================================== */

const crons = cronJobs();

/* AUTHENTICATION DATABASE MAINTENANCE */

crons.interval(
  'prune-expired-auth-records',

  {
    minutes: 15,
  },

  internal.auth.cleanup.prune,

  {},
);

/* INVESTMENT OFFERING CLOSURE */

crons.interval(
  'close-expired-investment-offerings',
  { minutes: 15 },
  internal.investments.catalog.closeExpiredOfferings,
  {},
);

/* INVESTMENT RETURN ACCRUAL */

crons.interval(
  'process-due-investment-returns',
  {
    minutes: 15,
  },
  internal.investments.return_scheduler.run,
  {},
);

export default crons;
