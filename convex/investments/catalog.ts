import { query, mutation } from '../_generated/server';

import { ConvexError, v } from 'convex/values';

import { parseDisplayAmount } from '../wallet/amounts';

import { getAdminIdentity, getInvestorIdentity, requireAdmin } from '../auth/identity';

import {
  INVESTMENT_POLICY,
  parseReturnRatePercent,
  validateInvestmentTerms,
} from './policy';

import {
  investmentCategory,
  investmentFrequency,
  investmentProductStatus,
} from './table';

function fail(message: string): never {
  throw new ConvexError(message);
}

function slugify(value: string) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function validateText(input: {
  name: string;
  brand: string;
  description: string;
  disclosure: string;
}) {
  if (
    input.name.trim().length < 4 ||
    input.name.trim().length > 100 ||
    input.brand.trim().length < 2 ||
    input.brand.trim().length > 80 ||
    input.description.trim().length < 20 ||
    input.description.trim().length > INVESTMENT_POLICY.maximumDescriptionLength ||
    input.disclosure.trim().length < 40 ||
    input.disclosure.trim().length > INVESTMENT_POLICY.maximumDisclosureLength
  ) {
    fail('Complete the product name, brand, description and risk disclosure.');
  }
}

function parseTerms(args: {
  minimumInvestment: string;
  maximumInvestment: string;
  returnRatePercent: string;
  status: 'draft' | 'active' | 'paused' | 'archived';
}) {
  try {
    const minimumInvestmentAtomic = parseDisplayAmount(args.minimumInvestment, 2);
    const maximumInvestmentAtomic = parseDisplayAmount(args.maximumInvestment, 2);
    const returnRateBps = args.returnRatePercent.trim() === ''
      ? 0
      : parseReturnRatePercent(args.returnRatePercent);

    validateInvestmentTerms({
      minimumInvestmentAtomic,
      maximumInvestmentAtomic,
      returnRateBps,
      status: args.status,
    });

    return {
      minimumInvestmentAtomic,
      maximumInvestmentAtomic,
      returnRateBps,
    };
  } catch (error) {
    fail(error instanceof Error ? error.message : 'Investment terms are invalid.');
  }
}

const productFields = {
  name: v.string(),
  brand: v.string(),
  category: investmentCategory,
  description: v.string(),
  disclosure: v.string(),
  minimumInvestment: v.string(),
  maximumInvestment: v.string(),
  returnRatePercent: v.string(),
  frequency: investmentFrequency,
  status: investmentProductStatus,
};

/** Active catalogue available to authenticated investors. */
export const publicList = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;

    const products = await ctx.db
      .query('investmentProducts')
      .withIndex('by_status', (q) => q.eq('status', 'active'))
      .order('desc')
      .take(100);

    return {
      currency: INVESTMENT_POLICY.currency,
      simulated: true as const,
      products: products.map((product) => ({
        id: product._id,
        slug: product.slug,
        name: product.name,
        brand: product.brand,
        category: product.category,
        description: product.description,
        disclosure: product.disclosure,
        minimumInvestmentAtomic: product.minimumInvestmentAtomic,
        maximumInvestmentAtomic: product.maximumInvestmentAtomic,
        returnRateBps: product.returnRateBps,
        frequency: product.frequency,
        publishedAt: product.publishedAt ?? product.createdAt,
      })),
    };
  },
});

/** Full catalogue for administrators, including drafts and paused products. */
export const adminList = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getAdminIdentity(ctx);
    if (!identity) return null;

    const products = await ctx.db
      .query('investmentProducts')
      .withIndex('by_created_at')
      .order('desc')
      .take(100);

    return {
      products,
      checkedAt: Date.now(),
    };
  },
});

/** Idempotently seed sample AI and semiconductor infrastructure themes. */
export const seedSample = mutation({
  args: {},

  handler: async (ctx) => {
    const { user } = await requireAdmin(ctx);

    const seeds = [
      {
        slug: 'nvidia-gpu-compute',
        name: 'NVIDIA GPU Compute Infrastructure',
        brand: 'NVIDIA',
        category: 'gpu_compute' as const,
        description: 'A simulated exposure theme focused on GPU compute capacity, accelerated computing infrastructure and data-centre equipment.',
      },
      {
        slug: 'anthropic-ai-infrastructure',
        name: 'AI Model Infrastructure — Anthropic Theme',
        brand: 'Anthropic',
        category: 'ai_infrastructure' as const,
        description: 'A simulated exposure theme focused on the compute, hosting and infrastructure economics associated with advanced AI model services.',
      },
      {
        slug: 'openai-ai-infrastructure',
        name: 'AI Model Infrastructure — OpenAI Theme',
        brand: 'OpenAI',
        category: 'ai_infrastructure' as const,
        description: 'A simulated exposure theme focused on AI compute demand, model-serving capacity and supporting data-centre infrastructure.',
      },
      {
        slug: 'google-gemini-compute',
        name: 'Gemini AI Compute Infrastructure',
        brand: 'Google Gemini',
        category: 'ai_infrastructure' as const,
        description: 'A simulated exposure theme focused on large-scale AI model compute, accelerator capacity and cloud infrastructure.',
      },
      {
        slug: 'intel-data-centre-compute',
        name: 'Intel Data-Centre Compute',
        brand: 'Intel',
        category: 'semiconductors' as const,
        description: 'A simulated exposure theme focused on data-centre processors, semiconductor platforms and AI acceleration infrastructure.',
      },
      {
        slug: 'amd-ryzen-epyc-compute',
        name: 'AMD Ryzen & EPYC Compute',
        brand: 'AMD',
        category: 'semiconductors' as const,
        description: 'A simulated exposure theme focused on Ryzen and EPYC processor ecosystems, compute hardware and server infrastructure.',
      },
    ];

    const now = Date.now();
    let created = 0;
    let skipped = 0;

    for (const seed of seeds) {
      const existing = await ctx.db
        .query('investmentProducts')
        .withIndex('by_slug', (q) => q.eq('slug', seed.slug))
        .unique();

      if (existing) {
        skipped += 1;
        continue;
      }

      await ctx.db.insert('investmentProducts', {
        ...seed,
        disclosure: 'Development simulation only. This product is a thematic sandbox offering, not direct shares, ownership, endorsement or an affiliation with the named company. The return rate is administrator-configured for testing and is not guaranteed. No real assets or external investments are purchased.',
        minimumInvestmentAtomic: '1000',
        maximumInvestmentAtomic: INVESTMENT_POLICY.maximumInvestmentAtomic,
        returnRateBps: 0,
        frequency: 'monthly',
        status: 'draft',
        createdBy: user._id,
        updatedBy: user._id,
        createdAt: now,
        updatedAt: now,
      });

      created += 1;
    }

    return {
      ok: true as const,
      created,
      skipped,
      total: seeds.length,
    };
  },
});

/** Create a new administrator-managed investment product. */
export const create = mutation({
  args: productFields,

  handler: async (ctx, args) => {
    const { user } = await requireAdmin(ctx);

    validateText(args);

    const slug = slugify(args.name);
    if (!slug) fail('Enter a valid investment name.');

    const existing = await ctx.db
      .query('investmentProducts')
      .withIndex('by_slug', (q) => q.eq('slug', slug))
      .unique();

    if (existing) fail('An investment with this name already exists.');

    const terms = parseTerms(args);
    const now = Date.now();

    const productId = await ctx.db.insert('investmentProducts', {
      slug,
      name: args.name.trim(),
      brand: args.brand.trim(),
      category: args.category,
      description: args.description.trim(),
      disclosure: args.disclosure.trim(),
      ...terms,
      frequency: args.frequency,
      status: args.status,
      createdBy: user._id,
      updatedBy: user._id,
      createdAt: now,
      updatedAt: now,
      ...(args.status === 'active' ? { publishedAt: now } : {}),
    });

    return { ok: true as const, productId };
  },
});

/** Update catalogue details and the terms offered to future investors. */
export const update = mutation({
  args: {
    productId: v.id('investmentProducts'),
    ...productFields,
  },

  handler: async (ctx, args) => {
    const { user } = await requireAdmin(ctx);
    const product = await ctx.db.get(args.productId);

    if (!product) fail('Investment product not found.');

    validateText(args);

    const terms = parseTerms(args);
    const now = Date.now();

    await ctx.db.patch(product._id, {
      name: args.name.trim(),
      brand: args.brand.trim(),
      category: args.category,
      description: args.description.trim(),
      disclosure: args.disclosure.trim(),
      ...terms,
      frequency: args.frequency,
      status: args.status,
      updatedBy: user._id,
      updatedAt: now,
      ...(args.status === 'active' && product.publishedAt === undefined
        ? { publishedAt: now }
        : {}),
    });

    return { ok: true as const, productId: product._id };
  },
});
