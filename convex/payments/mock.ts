import { parseAtomic } from '../wallet/amounts';

/* ========================================
   PAYMENT CONFIGURATION
======================================== */

export const MOCK_PAYMENT_CONFIG = {
  provider: 'mock',
  environment: 'sandbox',
  currency: 'USD',

  // Amounts are expressed in cents.
  minimumAmountAtomic: '100',
  maximumAmountAtomic: '1000000',

  simulated: true,
} as const;

/* ========================================
   PAYMENT TYPES
======================================== */

export type MockPaymentStatus =
  'pending' | 'succeeded' | 'declined' | 'cancelled' | 'expired';

export type MockPaymentRequest = {
  reference: string;
  currency: 'USD';
  amountAtomic: string;
};

export type MockPayment = MockPaymentRequest & {
  provider: 'mock';
  environment: 'sandbox';

  providerReference: string;

  status: MockPaymentStatus;

  simulated: true;
};

/* ========================================
   ENVIRONMENT RESTRICTIONS
======================================== */

export function isMockPaymentEnabled(): boolean {
  return (
    process.env.AUTH_SESSION_PREVIEW_ENABLED === 'true' &&
    process.env.WALLET_DEV_PROVISIONING_ENABLED === 'true' &&
    process.env.WALLET_DEV_FIAT_ENABLED === 'true' &&
    process.env.PAYMENT_PROVIDER === 'mock' &&
    process.env.PAYMENT_ENVIRONMENT === 'sandbox' &&
    process.env.PAYMENT_DEV_ENABLED === 'true' &&
    process.env.PAYMENT_LIVE_ENABLED === 'false'
  );
}

function assertMockPaymentEnabled(): void {
  if (!isMockPaymentEnabled()) {
    throw new Error(
      'Mock payments are disabled or the payment environment is invalid.',
    );
  }
}

/* ========================================
   REQUEST VALIDATION
======================================== */

export function validateMockPaymentRequest(request: MockPaymentRequest): void {
  if (
    request.reference.length > 80 ||
    request.reference !== request.reference.trim() ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(request.reference)
  ) {
    throw new Error('Invalid payment reference.');
  }

  if (request.currency !== 'USD') {
    throw new Error('Unsupported payment currency.');
  }

  const amount = parseAtomic(request.amountAtomic);

  const minimum = parseAtomic(MOCK_PAYMENT_CONFIG.minimumAmountAtomic);

  const maximum = parseAtomic(MOCK_PAYMENT_CONFIG.maximumAmountAtomic);

  if (amount < minimum || amount > maximum) {
    throw new Error('Simulated payment must be between $1.00 and $10,000.00.');
  }
}

/* ========================================
   PAYMENT STATUS VALIDATION
======================================== */

function isMockPaymentStatus(value: unknown): value is MockPaymentStatus {
  return (
    value === 'pending' ||
    value === 'succeeded' ||
    value === 'declined' ||
    value === 'cancelled' ||
    value === 'expired'
  );
}

/* ========================================
   INITIATE MOCK PAYMENT
======================================== */

export function createMockPayment(request: MockPaymentRequest): MockPayment {
  assertMockPaymentEnabled();

  validateMockPaymentRequest(request);

  return {
    reference: request.reference,

    provider: 'mock',
    environment: 'sandbox',

    providerReference: `mock:${request.reference}`,

    currency: 'USD',
    amountAtomic: request.amountAtomic,

    status: 'pending',

    simulated: true,
  };
}

/* ========================================
   RESOLVE MOCK PAYMENT
======================================== */

export function resolveMockPayment(
  payment: MockPayment,
  outcome: MockPaymentStatus,
): MockPayment {
  assertMockPaymentEnabled();

  validateMockPaymentRequest(payment);

  if (
    payment.provider !== 'mock' ||
    payment.environment !== 'sandbox' ||
    payment.simulated !== true ||
    payment.providerReference !== `mock:${payment.reference}` ||
    !isMockPaymentStatus(payment.status)
  ) {
    throw new Error('Invalid simulated payment identity.');
  }

  if (!isMockPaymentStatus(outcome)) {
    throw new Error('Unsupported simulated payment outcome.');
  }

  // Terminal outcomes cannot be changed.
  // Repeating the same outcome is allowed.

  if (payment.status !== 'pending' && payment.status !== outcome) {
    throw new Error('A completed payment outcome cannot be changed.');
  }

  return {
    reference: payment.reference,

    provider: 'mock',
    environment: 'sandbox',

    providerReference: payment.providerReference,

    currency: 'USD',
    amountAtomic: payment.amountAtomic,

    status: outcome,

    simulated: true,
  };
}
