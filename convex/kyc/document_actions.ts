'use node';

import sharp from 'sharp';
import { createHash } from 'node:crypto';

import { action } from '../_generated/server';
import { internal } from '../_generated/api';

import { ConvexError, v } from 'convex/values';

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_PIXELS = 20_000_000;

function supportedSignature(bytes: Uint8Array) {
  const jpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;

  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

  const png =
    bytes.length >= 8 && pngSignature.every((byte, i) => bytes[i] === byte);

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

export const upload = action({
  args: {
    applicationId: v.id('kycApplications'),
    expectedRevision: v.number(),
    expectedProfileRevision: v.number(),

    kind: v.union(
      v.literal('identity_front'),
      v.literal('identity_back'),
      v.literal('proof_of_address'),
    ),

    bytes: v.bytes(),

    // Development-only acknowledgement.
    syntheticAcknowledged: v.literal(true),
  },

  handler: async (ctx, args): Promise<{ ok: boolean }> => {
    if (args.bytes.byteLength === 0 || args.bytes.byteLength > MAX_BYTES) {
      throw new ConvexError('Choose a document image up to 3 MiB.');
    }

    if (!supportedSignature(new Uint8Array(args.bytes))) {
      throw new ConvexError('Choose a valid JPEG, PNG or WebP image.');
    }

    const target = {
      applicationId: args.applicationId,
      expectedRevision: args.expectedRevision,
      expectedProfileRevision: args.expectedProfileRevision,
      kind: args.kind,
    };

    // Authorization and rate limiting before decoding.
    await ctx.runMutation(internal.kyc.documents.reserveUpload, target);

    let processed: Buffer;

    try {
      const image = sharp(Buffer.from(args.bytes), {
        failOn: 'warning',
        limitInputPixels: MAX_PIXELS,
        animated: false,
      });

      const metadata = await image.metadata();

      const supported =
        metadata.format === 'jpeg' ||
        metadata.format === 'png' ||
        metadata.format === 'webp';

      if (
        !supported ||
        !metadata.width ||
        !metadata.height ||
        (metadata.pages ?? 1) !== 1 ||
        metadata.width * metadata.height > MAX_PIXELS ||
        Math.min(metadata.width, metadata.height) < 400 ||
        Math.max(metadata.width, metadata.height) < 800
      ) {
        throw new Error('Invalid image dimensions or format.');
      }

      // Preserve the full document.
      // No cropping, sharpening or text alteration.
      processed = await image
        .rotate()
        .resize({
          width: 3200,
          height: 3200,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .flatten({ background: '#ffffff' })
        .jpeg({
          quality: 94,
          chromaSubsampling: '4:4:4',
        })
        .toBuffer();
    } catch {
      throw new ConvexError(
        'The document image could not be processed. Choose a clear, non-animated image of at least 800 × 400 pixels.',
      );
    }

    if (processed.byteLength === 0 || processed.byteLength > MAX_BYTES) {
      throw new ConvexError(
        'The processed document exceeds the supported file size.',
      );
    }

    const sha256 = createHash('sha256').update(processed).digest('hex');

    return await ctx.runMutation(internal.kyc.documents.commitUpload, {
      ...target,
      bytes: new Uint8Array(processed).buffer,
      sha256,
    });
  },
});


/* ========================================
   AUTHENTICATED ADMIN EVIDENCE READ
======================================== */

export const read = action({
  args: {
    applicationId: v.id('kycApplications'),
    documentId: v.id('kycDocuments'),
  },

  handler: async (ctx, args): Promise<ArrayBuffer | null> => {
    const authorized = await ctx.runQuery(
      internal.kyc.admin.authorizeDocumentRead,
      args,
    );

    if (!authorized || authorized.contentType !== 'image/jpeg') {
      return null;
    }

    const file = await ctx.storage.get(authorized.storageId);

    if (
      !file ||
      file.type !== 'image/jpeg' ||
      file.size !== authorized.sizeBytes ||
      file.size <= 0 ||
      file.size > MAX_BYTES
    ) {
      return null;
    }

    return await file.arrayBuffer();
  },
});
