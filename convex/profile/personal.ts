import { mutation, query } from '../_generated/server';

import { v } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

import { personalDetailsValidator } from './table';

import { normalizeName, normalizeText, isValidDateOfBirth } from './validation';

import { calculateProfileCompletion } from './completion_policy';

/* ========================================
   GET PRIVATE PERSONAL INFORMATION
======================================== */

export const get = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const { user } = identity;

    const record = await ctx.db
      .query('personalDetails')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .unique();

    return {
      id: user._id,

      firstName: user.firstName ?? null,
      lastName: user.lastName ?? null,

      email: user.email,

      emailVerified: user.emailVerifiedAt > 0,

      details: record?.details ?? null,

      revision: record?.revision ?? 0,
    };
  },
});

/* ========================================
   UPDATE PERSONAL INFORMATION
======================================== */

export const update = mutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),

    details: personalDetailsValidator,

    expectedRevision: v.number(),

    expectedFirstName: v.union(v.string(), v.null()),

    expectedLastName: v.union(v.string(), v.null()),
  },

  handler: async (ctx, args) => {
    /* AUTHENTICATE INVESTOR */

    const { user } = await requireInvestor(ctx);

    const now = Date.now();

    /* VALIDATE NAMES */

    const firstName = normalizeName(args.firstName);

    const lastName = normalizeName(args.lastName);

    if (!firstName || !lastName) {
      return {
        ok: false,
        reason: 'invalid_name',
      } as const;
    }

    /* VALIDATE DATE OF BIRTH */

    if (!isValidDateOfBirth(args.details.dateOfBirth, now)) {
      return {
        ok: false,
        reason: 'invalid_date_of_birth',
      } as const;
    }

    /* VALIDATE RESIDENTIAL ADDRESS */

    const country = normalizeText(args.details.country, 100);

    const addressLine1 = normalizeText(args.details.addressLine1, 160);

    const addressLine2 = normalizeText(args.details.addressLine2, 160, false);

    const city = normalizeText(args.details.city, 100);

    const region = normalizeText(args.details.region, 100, false);

    const postalCode = normalizeText(args.details.postalCode, 24, false);

    if (
      country === null ||
      addressLine1 === null ||
      addressLine2 === null ||
      city === null ||
      region === null ||
      postalCode === null
    ) {
      return {
        ok: false,
        reason: 'invalid_address',
      } as const;
    }

    /* RETRIEVE EXISTING PRIVATE RECORD */

    const current = await ctx.db
      .query('personalDetails')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .unique();

    const currentRevision = current?.revision ?? 0;

    /* PREVENT CONCURRENT OVERWRITES */

    if (
      currentRevision !== args.expectedRevision ||
      (user.firstName ?? null) !== args.expectedFirstName ||
      (user.lastName ?? null) !== args.expectedLastName
    ) {
      return {
        ok: false,
        reason: 'profile_changed',
      } as const;
    }

    /* NORMALIZED PROFILE INFORMATION */

    const details = {
      dateOfBirth: args.details.dateOfBirth,
      gender: args.details.gender,

      country,

      addressLine1,
      addressLine2,

      city,
      region,
      postalCode,
    };

    const revision = currentRevision + 1;

    /* CALCULATE COMPLETION ON THE SERVER */

    const completion = calculateProfileCompletion(
      {
        firstName,
        lastName,

        emailVerifiedAt: user.emailVerifiedAt,
      },
      details,
      now,
    );

    /* SAVE PRIVATE PERSONAL DETAILS */

    if (current) {
      await ctx.db.patch(current._id, {
        details,
        revision,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert('personalDetails', {
        userId: user._id,
        details,
        revision,
        createdAt: now,
        updatedAt: now,
      });
    }

    /* UPDATE SHARED ACCOUNT RECORD */

    await ctx.db.patch(user._id, {
      firstName,
      lastName,

      profileCompleted: completion.completed,

      updatedAt: now,
    });

    // Record only the fact and revision of the profile change. Never copy
    // private identity or address fields into the activity feed.
    await ctx.db.insert('profileActivityEvents', {
      userId: user._id,
      actorUserId: user._id,
      event: 'profile_updated',
      profileRevision: revision,
      createdAt: now,
    });

    return {
      ok: true,

      revision,

      profileCompleted: completion.completed,

      percentage: completion.percentage,
    } as const;
  },
});
