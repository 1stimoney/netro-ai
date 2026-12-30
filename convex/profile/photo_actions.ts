'use node';

import sharp from 'sharp';

import { action } from '../_generated/server';
import { internal } from '../_generated/api';

import { v } from 'convex/values';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_INPUT_PIXELS = 25_000_000;
const MAX_STORED_BYTES = 512 * 1024;

type UploadResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        'invalid_image' | 'file_too_large' | 'photo_changed' | 'rate_limited';
    };

/* ========================================
   CHECK ACTUAL IMAGE SIGNATURE
======================================== */

function supportedSignature(bytes: Uint8Array): boolean {
  const jpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;

  const png =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;

  const webp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  return jpeg || png || webp;
}

/* ========================================
   AUTHENTICATED IMAGE UPLOAD
======================================== */

export const upload = action({
  args: {
    bytes: v.bytes(),

    expectedVersion: v.union(v.id('_storage'), v.null()),
  },

  handler: async (ctx, args): Promise<UploadResult> => {
    /* BOUND THE UPLOADED DATA */

    if (args.bytes.byteLength > MAX_UPLOAD_BYTES) {
      return {
        ok: false,
        reason: 'file_too_large',
      };
    }

    if (!supportedSignature(new Uint8Array(args.bytes))) {
      return {
        ok: false,
        reason: 'invalid_image',
      };
    }

    /* AUTHORIZATION AND RATE LIMIT */

    const reservation = await ctx.runMutation(
      internal.profile.photos.reserveUpload,
      {
        expectedVersion: args.expectedVersion,
      },
    );

    if (!reservation.ok) {
      return reservation;
    }

    let processed: Buffer;

    /* VALIDATE AND RE-ENCODE */

    try {
      const image = sharp(Buffer.from(args.bytes), {
        failOn: 'error',
        limitInputPixels: MAX_INPUT_PIXELS,
        animated: false,
      });

      const metadata = await image.metadata();

      const supportedFormat =
        metadata.format === 'jpeg' ||
        metadata.format === 'png' ||
        metadata.format === 'webp';

      if (
        !supportedFormat ||
        !metadata.width ||
        !metadata.height ||
        metadata.width * metadata.height > MAX_INPUT_PIXELS ||
        (metadata.pages ?? 1) !== 1
      ) {
        return {
          ok: false,
          reason: 'invalid_image',
        };
      }

      processed = await image
        .rotate()
        .resize(512, 512, {
          fit: 'cover',
          position: 'centre',
        })
        .flatten({
          background: '#ffffff',
        })
        .jpeg({
          quality: 85,
        })
        .toBuffer();
    } catch {
      return {
        ok: false,
        reason: 'invalid_image',
      };
    }

    if (processed.byteLength === 0 || processed.byteLength > MAX_STORED_BYTES) {
      return {
        ok: false,
        reason: 'invalid_image',
      };
    }

    /* COMMIT ONLY SERVER-PROCESSED BYTES */

    return await ctx.runMutation(internal.profile.photos.commitPhoto, {
      bytes: new Uint8Array(processed).buffer,

      expectedVersion: args.expectedVersion,
    });
  },
});

/* ========================================
   READ AUTHORIZED PROFILE PHOTO
======================================== */

export const read = action({
  args: {
    version: v.id('_storage'),
  },

  handler: async (ctx, args): Promise<ArrayBuffer | null> => {
    const authorized = await ctx.runQuery(
      internal.profile.photos.authorizeRead,
      {
        version: args.version,
      },
    );

    if (!authorized) return null;

    const file = await ctx.storage.get(args.version);

    if (!file || file.type !== 'image/jpeg' || file.size > MAX_STORED_BYTES) {
      return null;
    }

    return await file.arrayBuffer();
  },
});
