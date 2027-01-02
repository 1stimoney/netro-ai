import { mutation } from '../_generated/server';

import { requireAdmin } from '../auth/identity';

import { INVESTMENT_POLICY } from './policy';

/**
 * Idempotently seed the six development-only AI and semiconductor themes.
 *
 * Seeded records deliberately remain drafts with a zero return rate. An
 * administrator must configure the return rate, frequency and status before
 * an offering becomes visible to investors.
 */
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
