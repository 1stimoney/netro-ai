import type { AuthMode, AuthChallenge, UserRole } from './types';

/* ========================================
   NETRO AI — CLIENT AUTHENTICATION ERROR
======================================== */

export class AuthClientError extends Error {
  constructor(
    public readonly reason: string,
    public readonly retryAt?: number,
  ) {
    super(reason);
    this.name = 'AuthClientError';
  }
}

/* ========================================
   PRIVATE AUTHENTICATION REQUEST
======================================== */

async function authRequest(
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  let response: Response;

  try {
    response = await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'same-origin',

      headers: {
        'Content-Type': 'application/json',
      },

      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new AuthClientError('network_error');
  }

  let result: Record<string, unknown>;

  try {
    const data: unknown = await response.json();

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Invalid response.');
    }

    result = data as Record<string, unknown>;
  } catch {
    throw new AuthClientError('service_unavailable');
  }

  if (!response.ok || result.ok !== true) {
    throw new AuthClientError(
      typeof result.reason === 'string' ? result.reason : 'service_unavailable',

      typeof result.retryAt === 'number' && Number.isFinite(result.retryAt)
        ? result.retryAt
        : undefined,
    );
  }

  return result;
}

/* ========================================
   REQUEST REAL VERIFICATION CODE
======================================== */

export async function requestOtp(
  email: string,
  purpose: AuthMode,
  developmentConsent = false,
): Promise<AuthChallenge> {
  const result = await authRequest({
    operation: 'request',
    email,
    purpose,
    developmentConsent,
  });

  const { challengeId, expiresAt, resendAvailableAt } = result;

  if (
    typeof challengeId !== 'string' ||
    !challengeId ||
    typeof expiresAt !== 'number' ||
    !Number.isFinite(expiresAt) ||
    typeof resendAvailableAt !== 'number' ||
    !Number.isFinite(resendAvailableAt)
  ) {
    throw new AuthClientError('service_unavailable');
  }

  return {
    challengeId,
    expiresAt,
    resendAvailableAt,
  };
}

/* ========================================
   VERIFY OTP AND ESTABLISH SESSION
======================================== */

export async function verifyOtp(
  email: string,
  purpose: AuthMode,
  challengeId: string,
  code: string,
  developmentConsent = false,
): Promise<{ accountCreated: boolean; role: UserRole }> {
  const result = await authRequest({
    operation: 'verify',

    email,
    purpose,
    challengeId,
    code,
    developmentConsent,
  });

  if (
    result.role !== 'investor' &&
    result.role !== 'admin' &&
    result.role !== 'super_admin'
  ) {
    throw new AuthClientError('service_unavailable');
  }

  return {
    accountCreated: result.accountCreated === true,
    role: result.role,
  };
}

/* ========================================
   LOGOUT
======================================== */

export async function signOut() {
  await authRequest({
    operation: 'logout',
  });
}

/* ========================================
   USER-FRIENDLY ERROR MESSAGES
======================================== */

export function getAuthErrorMessage(error: unknown): string {
  if (!(error instanceof AuthClientError)) {
    return 'Something went wrong. Please try again.';
  }

  switch (error.reason) {
    case 'invalid_email':
      return 'Please enter a valid email address.';

    case 'invalid_input':
      return 'Please check the information you entered.';

    case 'invalid_code':
      return 'That verification code is incorrect. Please try again.';

    case 'expired':
      return 'Your verification code has expired. Request a new code.';

    case 'locked':
      return 'Too many incorrect attempts. Request a new code when available.';

    case 'consent_required':
      return 'Please acknowledge the development terms before creating an account.';

    case 'invalid_challenge':
    case 'challenge_unavailable':
      return 'This verification request is no longer available. Request a new code.';

    case 'cooldown':
    case 'rate_limited': {
      if (error.retryAt) {
        const seconds = Math.max(
          1,
          Math.ceil((error.retryAt - Date.now()) / 1000),
        );

        return seconds < 60
          ? `Please wait ${seconds} seconds before trying again.`
          : `Please wait approximately ${Math.ceil(
              seconds / 60,
            )} minutes before trying again.`;
      }

      return 'Too many requests. Please try again later.';
    }

    case 'account_unavailable':
      return "We couldn't complete authentication using this request. Check whether you selected the correct sign-in or registration option.";

    case 'delivery_failed':
      return "We couldn't send your verification email. Please try again when available.";

    case 'network_error':
      return 'The connection was interrupted. If you just verified a code, your session may already exist. Check your session before requesting another code.';

    case 'forbidden':
      return 'Authentication is unavailable from this address.';

    default:
      return 'Authentication is temporarily unavailable. Please try again later.';
  }
}
