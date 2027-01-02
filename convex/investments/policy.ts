import { parseAtomic, parseDisplayAmount } from '../wallet/amounts';

export const INVESTMENT_POLICY = {
  currency: 'USD_TEST',
  decimals: 2,
  maximumInvestmentAtomic: '1000000', // $10,000.00 per position
  maximumReturnRateBps: 10000, // 100.00% per cycle; sandbox guardrail
  defaultReturnPeriods: 12,
  maximumReturnPeriods: 365,
  maximumDescriptionLength: 1200,
  maximumDisclosureLength: 2000,
  maximumCatchUpPeriods: 12,
  dueBatchSize: 50,
} as const;

export type InvestmentFrequency = 'daily' | 'weekly' | 'monthly';

export function parseInvestmentAmount(value: string): string {
  const amount = parseDisplayAmount(value, INVESTMENT_POLICY.decimals);
  const atomic = parseAtomic(amount);

  if (atomic <= BigInt(0)) {
    throw new Error('Investment amount must be greater than zero.');
  }

  if (atomic > parseAtomic(INVESTMENT_POLICY.maximumInvestmentAtomic)) {
    throw new Error('Investment amount exceeds the $10,000.00 sandbox limit.');
  }

  return amount;
}

/** Convert a percent string such as 2.50 into basis points (250). */
export function parseReturnRatePercent(value: string): number {
  if (
    value.length > 8 ||
    value !== value.trim() ||
    !/^(0|[1-9][0-9]*)(\.[0-9]{1,2})?$/.test(value)
  ) {
    throw new Error('Enter a return percentage with up to two decimal places.');
  }

  const [whole, fraction = ''] = value.split('.');
  const basisPoints = BigInt(whole) * BigInt(100) +
    BigInt(fraction.padEnd(2, '0'));

  if (
    basisPoints <= BigInt(0) ||
    basisPoints > BigInt(INVESTMENT_POLICY.maximumReturnRateBps)
  ) {
    throw new Error('Return rate must be greater than 0% and no more than 100% per cycle.');
  }

  return Number(basisPoints);
}

export function formatReturnRatePercent(basisPoints: number): string {
  if (!Number.isInteger(basisPoints) || basisPoints < 0) {
    throw new Error('Invalid return rate.');
  }

  return (basisPoints / 100).toFixed(2);
}

export function calculateReturnAmountAtomic(
  principalAtomic: string,
  returnRateBps: number,
): string {
  const principal = parseAtomic(principalAtomic);

  if (
    !Number.isInteger(returnRateBps) ||
    returnRateBps <= 0 ||
    returnRateBps > INVESTMENT_POLICY.maximumReturnRateBps
  ) {
    throw new Error('Invalid investment return rate.');
  }

  const amount = (principal * BigInt(returnRateBps)) / BigInt(10000);

  if (amount <= BigInt(0)) {
    throw new Error('Investment amount and return rate produce less than one cent per cycle.');
  }

  return amount.toString(10);
}

export function validateInvestmentTerms(input: {
  minimumInvestmentAtomic: string;
  maximumInvestmentAtomic: string;
  returnRateBps: number;
  returnPeriods: number;
  status: 'draft' | 'active' | 'paused' | 'closed' | 'archived';
}) {
  const minimum = parseAtomic(input.minimumInvestmentAtomic);
  const maximum = parseAtomic(input.maximumInvestmentAtomic);

  if (minimum <= BigInt(0) || maximum < minimum) {
    throw new Error('Investment minimum and maximum amounts are invalid.');
  }

  if (maximum > parseAtomic(INVESTMENT_POLICY.maximumInvestmentAtomic)) {
    throw new Error('Maximum investment cannot exceed $10,000.00 in the sandbox.');
  }

  if (
    !Number.isInteger(input.returnRateBps) ||
    input.returnRateBps < 0 ||
    input.returnRateBps > INVESTMENT_POLICY.maximumReturnRateBps
  ) {
    throw new Error('Return rate is outside the supported range.');
  }

  if (
    !Number.isSafeInteger(input.returnPeriods) ||
    input.returnPeriods < 1 ||
    input.returnPeriods > INVESTMENT_POLICY.maximumReturnPeriods
  ) {
    throw new Error(`Return duration must be between 1 and ${INVESTMENT_POLICY.maximumReturnPeriods} periods.`);
  }

  if (input.status === 'active') {
    if (input.returnRateBps <= 0) {
      throw new Error('Set a return rate before publishing this investment.');
    }

    calculateReturnAmountAtomic(input.minimumInvestmentAtomic, input.returnRateBps);
  }
}

function addUtcMonthsFromAnchor(timestamp: number, months: number): number {
  const current = new Date(timestamp);
  const year = current.getUTCFullYear();
  const month = current.getUTCMonth();
  const day = current.getUTCDate();

  const targetMonthStart = new Date(Date.UTC(year, month + months, 1));
  const targetYear = targetMonthStart.getUTCFullYear();
  const targetMonth = targetMonthStart.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDay);

  return Date.UTC(
    targetYear,
    targetMonth,
    targetDay,
    current.getUTCHours(),
    current.getUTCMinutes(),
    current.getUTCSeconds(),
    current.getUTCMilliseconds(),
  );
}

/** Calculate a due date from the original start to prevent month-end drift. */
export function getReturnDueAt(
  startedAt: number,
  frequency: InvestmentFrequency,
  periodNumber: number,
): number {
  if (
    !Number.isFinite(startedAt) ||
    startedAt <= 0 ||
    !Number.isSafeInteger(periodNumber) ||
    periodNumber < 1
  ) {
    throw new Error('Invalid return schedule reference.');
  }

  if (frequency === 'daily') {
    return startedAt + periodNumber * 24 * 60 * 60 * 1000;
  }

  if (frequency === 'weekly') {
    return startedAt + periodNumber * 7 * 24 * 60 * 60 * 1000;
  }

  if (frequency === 'monthly') {
    return addUtcMonthsFromAnchor(startedAt, periodNumber);
  }

  throw new Error('Unsupported return frequency.');
}

export function addReturnInterval(
  timestamp: number,
  frequency: InvestmentFrequency,
): number {
  return getReturnDueAt(timestamp, frequency, 1);
}

export function buildReturnPeriodKey(
  investmentId: string,
  periodEndAt: number,
): string {
  if (!investmentId || !Number.isSafeInteger(periodEndAt) || periodEndAt <= 0) {
    throw new Error('Invalid investment return period reference.');
  }

  return `investment-return:${investmentId}:${periodEndAt}`;
}
