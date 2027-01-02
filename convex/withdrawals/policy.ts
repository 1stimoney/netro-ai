import { parseAtomic, parseDisplayAmount } from '../wallet/amounts';

/**
 * Crypto withdrawals are manually reviewed and paid by an authorized operator.
 * The USD_TEST ledger remains the source of truth for investor balances.
 */
export const WITHDRAWAL_POLICY = {
  version: 2,

  environment: 'sandbox',
  provider: 'mock',
  payoutMethod: 'crypto_manual',

  currency: 'USD',
  assetKey: 'netro-fiat-usd-sandbox-v1',
  assetSymbol: 'USD_TEST',
  decimals: 2,

  minimumAmountAtomic: '100',
  maximumAmountAtomic: '1000000',

  maximumPendingPerInvestor: 3,
  maximumRequestsPerHour: 5,
  maximumRequestsPer24Hours: 10,

  hourlyWindowMs: 60 * 60 * 1000,
  dailyWindowMs: 24 * 60 * 60 * 1000,

  feeAtomic: '0',
  feesEnabled: false,
  livePayoutsEnabled: false,

  supportedCryptoAssets: ['USDT', 'BTC'] as const,
  supportedNetworks: ['TRC20', 'BITCOIN'] as const,
} as const;

export const withdrawalStatusValues = [
  'pending',
  'under_review',
  'approved',
  'processing',
  'completed',
  'rejected',
  'failed',
  'cancelled',
] as const;

export type WithdrawalStatus =
  (typeof withdrawalStatusValues)[number];

const allowedTransitions: Record<
  WithdrawalStatus,
  readonly WithdrawalStatus[]
> = {
  pending: ['under_review', 'rejected', 'cancelled'],
  under_review: ['approved', 'rejected'],
  approved: ['processing', 'rejected'],
  processing: ['completed', 'failed', 'under_review'],
  completed: [],
  rejected: [],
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
    status === 'completed' ||
    status === 'rejected' ||
    status === 'failed' ||
    status === 'cancelled'
  );
}

/**
 * Investor cancellation is permitted only while the request is still pending
 * and before an administrator has started reviewing or processing it.
 */
export function canInvestorCancelWithdrawal(
  status: WithdrawalStatus,
): boolean {
  return status === 'pending';
}

/**
 * Retain the existing fail-closed sandbox gate. It enables request recording
 * and manual admin workflow only; it never enables a live crypto transfer.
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

export function parseWithdrawalAmount(
  amount: string,
  minimumAmountAtomic: string = WITHDRAWAL_POLICY.minimumAmountAtomic,
): string {
  const amountAtomic = parseDisplayAmount(
    amount,
    WITHDRAWAL_POLICY.decimals,
  );

  validateWithdrawalAmountAtomic(amountAtomic, minimumAmountAtomic);

  return amountAtomic;
}

/** Validate and normalize the administrator-controlled USD minimum. */
export function parseMinimumWithdrawalAmount(amount: string): string {
  const minimumAmountAtomic = parseDisplayAmount(
    amount,
    WITHDRAWAL_POLICY.decimals,
  );
  const minimum = parseAtomic(minimumAmountAtomic);

  if (minimum < BigInt('1')) {
    throw new Error('The minimum withdrawal limit must be at least $0.01.');
  }

  if (minimum > BigInt(WITHDRAWAL_POLICY.maximumAmountAtomic)) {
    throw new Error('The minimum withdrawal limit cannot exceed the $10,000.00 maximum.');
  }

  return minimumAmountAtomic;
}

export function validateWithdrawalAmountAtomic(
  amountAtomic: string,
  minimumAmountAtomic: string = WITHDRAWAL_POLICY.minimumAmountAtomic,
): string {
  const amount = parseAtomic(amountAtomic);

  if (amount < BigInt(minimumAmountAtomic)) {
    throw new Error('Withdrawal amount is below the configured minimum.');
  }

  if (amount > BigInt(WITHDRAWAL_POLICY.maximumAmountAtomic)) {
    throw new Error('Withdrawal amount exceeds the sandbox maximum.');
  }

  return amount.toString(10);
}
