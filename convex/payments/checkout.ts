import { query } from '../_generated/server';

import { getInvestorIdentity } from '../auth/identity';

import { isMockPaymentEnabled, MOCK_PAYMENT_CONFIG } from './mock';

export const configuration = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getInvestorIdentity(ctx);

    if (!identity) {
      return null;
    }

    const { user } = identity;

    const emailVerified =
      Number.isFinite(user.emailVerifiedAt) &&
      user.emailVerifiedAt > 0 &&
      user.emailVerifiedAt <= Date.now();

    return {
      investorId: user._id,

      enabled: isMockPaymentEnabled(),
      emailVerified,

      developmentOnly: true as const,
      simulated: true as const,

      livePaymentsEnabled: false as const,

      provider: MOCK_PAYMENT_CONFIG.provider,
      environment: MOCK_PAYMENT_CONFIG.environment,
      currency: MOCK_PAYMENT_CONFIG.currency,

      minimumAmountAtomic: MOCK_PAYMENT_CONFIG.minimumAmountAtomic,

      maximumAmountAtomic: MOCK_PAYMENT_CONFIG.maximumAmountAtomic,
    };
  },
});
