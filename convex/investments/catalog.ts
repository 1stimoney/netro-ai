import { query, mutation, internalMutation } from '../_generated/server';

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
  returnPeriods: number;
  offeringClosesAt: number | null;
  status: 'draft' | 'active' | 'paused' | 'closed' | 'archived';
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
      returnPeriods: args.returnPeriods,
      status: args.status,
    });

    if (
      args.offeringClosesAt !== null &&
      (!Number.isSafeInteger(args.offeringClosesAt) || args.offeringClosesAt <= 0)
    ) {
      fail('The offering closing date is invalid.');
    }

    return {
      minimumInvestmentAtomic,
      maximumInvestmentAtomic,
      returnRateBps,
      returnPeriods: args.returnPeriods,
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
  returnPeriods: v.number(),
  offeringClosesAt: v.union(v.number(), v.null()),
  status: investmentProductStatus,
};

/** Active catalogue available to authenticated investors. */
export const publicList = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);
    if (!identity) return null;

    const now = Date.now();
    const products = await ctx.db
      .query('investmentProducts')
      .withIndex('by_status', (q) => q.eq('status', 'active'))
      .order('desc')
      .take(100);

    return {
      currency: INVESTMENT_POLICY.currency,
      simulated: true as const,
      products: products
        .filter((product) => product.offeringClosesAt === undefined || product.offeringClosesAt > now)
        .map((product) => ({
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
        returnPeriods: product.returnPeriods ?? INVESTMENT_POLICY.defaultReturnPeriods,
        offeringClosesAt: product.offeringClosesAt ?? null,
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

/** Close expired offerings in bounded batches; the public purchase path also enforces the date. */
export const closeExpiredOfferings = internalMutation({
  args: {},

  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query('investmentProducts')
      .withIndex('by_status_offering_closes_at', (q) =>
        q.eq('status', 'active').gte('offeringClosesAt', 1).lte('offeringClosesAt', now),
      )
      .order('asc')
      .take(100);

    for (const product of expired) {
      await ctx.db.patch(product._id, {
        status: 'closed',
        updatedAt: now,
      });
    }

    return { closed: expired.length, checkedAt: now };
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
      ...(args.offeringClosesAt === null ? {} : { offeringClosesAt: args.offeringClosesAt }),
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
      offeringClosesAt: args.offeringClosesAt === null ? undefined : args.offeringClosesAt,
      updatedBy: user._id,
      updatedAt: now,
      ...(args.status === 'active' && product.publishedAt === undefined
        ? { publishedAt: now }
        : {}),
    });

    return { ok: true as const, productId: product._id };
  },
});
