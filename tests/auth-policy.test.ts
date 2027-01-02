import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  assertAuthEmailAllowed,
  assertRegistrationAllowed,
  isAuthEmailAllowed,
  isRegistrationAllowed,
} from '../convex/auth/policy';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('authentication environment policy', () => {
  it('keeps test-only access restricted to the configured email', () => {
    vi.stubEnv('AUTH_REGISTRATION_MODE', 'test_only');
    vi.stubEnv('AUTH_TEST_EMAIL', 'tester@example.com');

    expect(isAuthEmailAllowed('tester@example.com')).toBe(true);
    expect(isAuthEmailAllowed('other@example.com')).toBe(false);
    expect(isRegistrationAllowed('tester@example.com')).toBe(true);
  });

  it('keeps multi-user development access behind the preview flag', () => {
    vi.stubEnv('AUTH_REGISTRATION_MODE', 'multi_user_dev');
    vi.stubEnv('AUTH_SESSION_PREVIEW_ENABLED', 'false');
    expect(isAuthEmailAllowed('investor@example.com')).toBe(false);

    vi.stubEnv('AUTH_SESSION_PREVIEW_ENABLED', 'true');
    expect(isAuthEmailAllowed('investor@example.com')).toBe(true);
    expect(isRegistrationAllowed('investor@example.com')).toBe(true);
  });

  it('allows existing accounts to authenticate in production login-only mode', () => {
    vi.stubEnv('AUTH_REGISTRATION_MODE', 'login_only');
    vi.stubEnv('AUTH_SESSION_PREVIEW_ENABLED', 'false');

    expect(isAuthEmailAllowed('existing@example.com')).toBe(true);
    expect(isRegistrationAllowed('new@example.com')).toBe(false);
    expect(() => assertAuthEmailAllowed('existing@example.com')).not.toThrow();
    expect(() => assertRegistrationAllowed('new@example.com')).toThrow(
      'Registration is unavailable.',
    );
  });

  it('allows registration only when production registration is explicitly enabled', () => {
    vi.stubEnv('AUTH_REGISTRATION_MODE', 'production');
    vi.stubEnv('AUTH_SESSION_PREVIEW_ENABLED', 'false');

    expect(isAuthEmailAllowed('investor@example.com')).toBe(true);
    expect(isRegistrationAllowed('investor@example.com')).toBe(true);
    expect(isAuthEmailAllowed('not-an-email')).toBe(false);
  });

  it('fails closed for unknown configuration', () => {
    vi.stubEnv('AUTH_REGISTRATION_MODE', 'unexpected');
    expect(isAuthEmailAllowed('investor@example.com')).toBe(false);
    expect(isRegistrationAllowed('investor@example.com')).toBe(false);
  });
});
