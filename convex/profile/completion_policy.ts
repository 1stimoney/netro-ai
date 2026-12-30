import type { Doc } from '../_generated/dataModel';

import { normalizeName, normalizeText, isValidDateOfBirth } from './validation';

/* ========================================
   NETRO AI — COMPLETION POLICY TYPES
======================================== */

type CompletionUser = Pick<
  Doc<'users'>,
  'firstName' | 'lastName' | 'emailVerifiedAt'
>;

type PersonalDetails = Doc<'personalDetails'>['details'];

export const PROFILE_COMPLETION_POLICY_VERSION = 1;

/* ========================================
   CALCULATE ACTUAL PROFILE COMPLETION
======================================== */

export function calculateProfileCompletion(
  user: CompletionUser,
  details: PersonalDetails | null,
  now: number,
) {
  const emailComplete =
    Number.isFinite(user.emailVerifiedAt) &&
    user.emailVerifiedAt > 0 &&
    user.emailVerifiedAt <= now;

  const nameComplete =
    normalizeName(user.firstName ?? '') !== null &&
    normalizeName(user.lastName ?? '') !== null;

  const birthDateComplete =
    details !== null && isValidDateOfBirth(details.dateOfBirth, now);

  const countryComplete =
    details !== null && normalizeText(details.country, 100) !== null;

  const addressComplete =
    details !== null &&
    normalizeText(details.addressLine1, 160) !== null &&
    normalizeText(details.city, 100) !== null &&
    normalizeText(details.addressLine2, 160, false) !== null &&
    normalizeText(details.region, 100, false) !== null &&
    normalizeText(details.postalCode, 24, false) !== null;

  /* REQUIRED COMPLETION STEPS */

  const steps = [
    {
      id: 'email',
      label: 'Email verification',
      complete: emailComplete,
    },
    {
      id: 'name',
      label: 'Full name',
      complete: nameComplete,
    },
    {
      id: 'birth_date',
      label: 'Date of birth',
      complete: birthDateComplete,
    },
    {
      id: 'country',
      label: 'Country of residence',
      complete: countryComplete,
    },
    {
      id: 'address',
      label: 'Residential address',
      complete: addressComplete,
    },
  ] as const;

  const totalSteps = steps.length;

  const completedSteps = steps.filter((step) => step.complete).length;

  const percentage = Math.round((completedSteps / totalSteps) * 100);

  return {
    policyVersion: PROFILE_COMPLETION_POLICY_VERSION,

    completed: completedSteps === totalSteps,

    completedSteps,
    totalSteps,
    percentage,

    steps,
  };
}
