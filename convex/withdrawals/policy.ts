import { parseAtomic, parseDisplayAmount } from '../wallet/amounts';

/**
 * Phase 7.6A policy.
 *
 * These limits apply only to the simulated USD_TEST withdrawal flow.
 * They are not production limits and must be reviewed before live payouts.
 */
export const WITHDRAWAL_POLICY = {
  version: 1,

  environment: 'sandbox',
  provider: 'mock',
  payoutMethod: 'bank_transfer',

  currency: 'USD',
  assetKey: 'netro-fiat-usd-sandbox-v1',
  assetSymbol: 'USD_TEST',
  decimals: 2,

  // Sandbox-only guardrails: $1 minimum, $10,000 maximum.
  minimumAmountAtomic: '100',
  maximumAmountAtomic: '1000000',

  maximumPendingPerInvestor: 3,
  maximumRequestsPerHour: 5,
  maximumRequestsPer24Hours: 10,

  hourlyWindowMs: 60 * 60 * 1000,
  dailyWindowMs: 24 * 60 * 60 * 1000,

  // Fees and live payouts are deliberately unavailable in this phase.
  feeAtomic: '0',
  feesEnabled: false,
  livePayoutsEnabled: false,

  beneficiary: {
    verificationRequired: true,
    allowThirdParty: false,
    persistPlaintextAccountNumber: false,
  },
} as const;

export const withdrawalStatusValues = [
  'requested',
  'processing',
  'review_required',
  'paid',
  'failed',
  'cancelled',
] as const;

export type WithdrawalStatus =
  (typeof withdrawalStatusValues)[number];

const allowedTransitions: Record<
  WithdrawalStatus,
  readonly WithdrawalStatus[]
> = {
  requested: [
    'processing',
    'review_required',
    'failed',
    'cancelled',
  ],

  processing: [
    'paid',
    'review_required',
    'failed',
  ],

  review_required: [
    'processing',
    'failed',
    'cancelled',
  ],

  paid: [],
  failed: [],
  cancelled: [],
};

export function isAllowedWithdrawalTransition(
  from: WithdrawalStatus,
  to: WithdrawalStatus,
): boolean {
  return allowedTransitions[from].includes(to);
}

export function isTerminalWithdrawalStatus(
  status: WithdrawalStatus,
): boolean {
  return (
    status === 'paid' ||
    status === 'failed' ||
    status === 'cancelled'
  );
}

/**
 * Investor self-cancellation is allowed only before a payout
 * has been handed to the payout provider.
 */
export function canInvestorCancelWithdrawal(
  status: WithdrawalStatus,
): boolean {
  return status === 'requested';
}

/**
 * This gate enables only the mock sandbox provider.
 * Missing environment variables fail closed.
 */
export function isMockWithdrawalEnabled(): boolean {
  return (
    process.env.WITHDRAWAL_PROVIDER === 'mock' &&
    process.env.WITHDRAWAL_ENVIRONMENT === 'sandbox' &&
    process.env.WITHDRAWAL_DEV_ENABLED === 'true' &&
    process.env.WITHDRAWAL_LIVE_ENABLED !== 'true'
  );
}

export function validateWithdrawalRequestKey(
  requestKey: string,
): void {
  if (!/^[a-f0-9]{32}$/.test(requestKey)) {
    throw new Error('Invalid withdrawal request key.');
  }
}

/**
 * Parse a human-readable USD amount into exact cents.
 * Floating-point arithmetic is never used.
 */
export function parseWithdrawalAmount(
  amount: string,
): string {
  const amountAtomic = parseDisplayAmount(
    amount,
    WITHDRAWAL_POLICY.decimals,
  );

  validateWithdrawalAmountAtomic(amountAtomic);

  return amountAtomic;
}

/**
 * Validate a canonical atomic-unit amount received from
 * an internal workflow or persisted record.
 */
export function validateWithdrawalAmountAtomic(
  amountAtomic: string,
): string {
  const amount = parseAtomic(amountAtomic);

  if (amount < BigInt(WITHDRAWAL_POLICY.minimumAmountAtomic)) {
    throw new Error('Withdrawal amount is below the sandbox minimum.');
  }

  if (amount > BigInt(WITHDRAWAL_POLICY.maximumAmountAtomic)) {
    throw new Error('Withdrawal amount exceeds the sandbox maximum.');
  }

  return amount.toString(10);
}
