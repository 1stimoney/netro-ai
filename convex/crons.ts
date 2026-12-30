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

export default crons;
