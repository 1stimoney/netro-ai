import {
  query,
  mutation,
  internalMutation,
  internalQuery,
} from '../_generated/server';

import { v } from 'convex/values';

import { getInvestorIdentity, requireInvestor } from '../auth/identity';

const photoVersion = v.union(v.id('_storage'), v.null());

const UPLOAD_COOLDOWN_MS = 15_000;
const MAX_STORED_BYTES = 512 * 1024;

/* ========================================
   CURRENT INVESTOR PHOTO VERSION
======================================== */

export const current = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) return null;

    return {
      version: identity.user.avatarStorageId ?? null,
    };
  },
});

/* ========================================
   RESERVE AN AUTHORIZED UPLOAD ATTEMPT
======================================== */

export const reserveUpload = internalMutation({
  args: {
    expectedVersion: photoVersion,
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    const now = Date.now();

    if ((user.avatarStorageId ?? null) !== args.expectedVersion) {
      return {
        ok: false,
        reason: 'photo_changed',
      } as const;
    }

    const previous = user.lastAvatarUploadAttemptAt ?? 0;

    if (now - previous < UPLOAD_COOLDOWN_MS) {
      return {
        ok: false,
        reason: 'rate_limited',
      } as const;
    }

    await ctx.db.patch(user._id, {
      lastAvatarUploadAttemptAt: now,
    });

    return {
      ok: true,
    } as const;
  },
});

/* ========================================
   STORE SERVER-PROCESSED PHOTO
======================================== */

export const commitPhoto = internalMutation({
  args: {
    bytes: v.bytes(),
    expectedVersion: photoVersion,
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    const previousStorageId = user.avatarStorageId ?? null;

    /* CONCURRENT EDIT PROTECTION */

    if (previousStorageId !== args.expectedVersion) {
      return {
        ok: false,
        reason: 'photo_changed',
      } as const;
    }

    /* CHECK PROCESSED FILE SIZE */

    if (
      args.bytes.byteLength === 0 ||
      args.bytes.byteLength > MAX_STORED_BYTES
    ) {
      return {
        ok: false,
        reason: 'invalid_image',
      } as const;
    }

    /* STORE THE VALIDATED JPEG */

    const storageId = await ctx.storage.store(
      new Blob([args.bytes], {
        type: 'image/jpeg',
      }),
    );

    /* UPDATE THE AUTHENTICATED ACCOUNT */

    await ctx.db.patch(user._id, {
      avatarStorageId: storageId,
      updatedAt: Date.now(),
    });

    /* REMOVE THE PREVIOUS AVATAR */

    if (previousStorageId) {
      await ctx.storage.delete(previousStorageId);
    }

    return {
      ok: true,
    } as const;
  },
});

/* ========================================
   AUTHORIZE A PRIVATE PHOTO REQUEST
======================================== */

export const authorizeRead = internalQuery({
  args: {
    version: v.id('_storage'),
  },

  handler: async (ctx, args) => {
    const identity = await getInvestorIdentity(ctx);

    return identity !== null && identity.user.avatarStorageId === args.version;
  },
});

/* ========================================
   REMOVE OWN PROFILE PHOTO
======================================== */

export const remove = mutation({
  args: {
    expectedVersion: photoVersion,
  },

  handler: async (ctx, args) => {
    const { user } = await requireInvestor(ctx);

    const storageId = user.avatarStorageId ?? null;

    if (storageId !== args.expectedVersion) {
      return {
        ok: false,
        reason: 'photo_changed',
      } as const;
    }

    if (storageId) {
      await ctx.db.patch(user._id, {
        avatarStorageId: undefined,
        updatedAt: Date.now(),
      });

      await ctx.storage.delete(storageId);
    }

    return {
      ok: true,
    } as const;
  },
});
