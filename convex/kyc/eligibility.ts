import type { Doc } from '../_generated/dataModel';

import type { QueryCtx, MutationCtx } from '../_generated/server';

import { calculateProfileCompletion } from '../profile/completion_policy';

import {
  calculateAge,
  getKycConfiguration,
  isCountryAllowed,
  KYC_POLICY,
} from './policy';

type EligibilityCtx = QueryCtx | MutationCtx;

export async function getKycEligibility(
  ctx: EligibilityCtx,
  user: Doc<'users'>,
  now: number,
) {
  const record = await ctx.db
    .query('personalDetails')
    .withIndex('by_user', (q) => q.eq('userId', user._id))
    .unique();

  const completion = calculateProfileCompletion(
    user,
    record?.details ?? null,
    now,
  );

  const configuration = getKycConfiguration();

  const age = record ? calculateAge(record.details.dateOfBirth, now) : null;

  const minimumAgeMet = age !== null && age >= KYC_POLICY.minimumAge;

  const countryAllowed =
    record !== null &&
    isCountryAllowed(record.details.country, configuration.countries);

  const eligible =
    configuration.enabled &&
    user.status === 'active' &&
    user.role === 'investor' &&
    completion.completed &&
    minimumAgeMet &&
    countryAllowed;

  return {
    // Internal only.
    record,

    // Safe summary for investor-facing queries.
    summary: {
      enabled: configuration.enabled,
      policyVersion: KYC_POLICY.version,
      minimumAge: KYC_POLICY.minimumAge,

      profileComplete: completion.completed,
      birthDateProvided: age !== null,

      countryProvided:
        record !== null && record.details.country.trim().length > 0,

      minimumAgeMet,
      countryAllowed,

      eligible,
    },
  };
}
