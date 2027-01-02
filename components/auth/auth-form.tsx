'use client';

import { useState, useEffect, useRef, type FormEvent } from 'react';

import Link from 'next/link';

import {
  Fingerprint,
  LogIn,
  Mail,
  MailCheck,
  ArrowUpRight,
  ArrowLeft,
  ShieldCheck,
  Clock,
} from 'lucide-react';

import { LiquidButton } from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

import type { AuthMode, AuthChallenge } from '@/lib/auth/types';

import {
  requestOtp,
  verifyOtp,
  AuthClientError,
  getAuthErrorMessage,
} from '@/lib/auth/auth-client';

import OtpInput from './otp-input';

/* ========================================
   NETRO AI — AUTHENTICATION CONTENT
======================================== */

const authContent = {
  register: {
    icon: Fingerprint,
    title: 'Create your account.',

    description:
      'Your journey with Netro AI begins here. Enter your email address to get started.',

    submitLabel: 'Continue with email',

    verificationTitle: 'Verify your email.',
    verificationLabel: 'Verify email',

    alternateQuestion: 'Already have an account?',

    alternateLabel: 'Sign in',
    alternateHref: '/login',
  },

  login: {
    icon: LogIn,
    title: 'Welcome back.',

    description:
      'Continue your journey with Netro AI. Enter your email address to sign in to your account.',

    submitLabel: 'Sign in with email',

    verificationTitle: 'Verify your sign-in.',
    verificationLabel: 'Verify and sign in',

    alternateQuestion: 'New to Netro AI?',
    alternateLabel: 'Create an account',
    alternateHref: '/register',
  },
};

/* ========================================
   AUTHENTICATION TYPES
======================================== */

type FormStep = 'email' | 'verification';

type PendingOperation = 'send' | 'verify' | 'resend' | null;

interface AuthFormProps {
  mode: AuthMode;
  enabled: boolean;
}

/* ========================================
   COUNTDOWN FORMATTER
======================================== */

function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;

  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

/* ========================================
   SHARED AUTHENTICATION FORM
======================================== */

export default function AuthForm({ mode, enabled }: AuthFormProps) {
  const { notify } = useLiquid();

  const content = authContent[mode];
  const Icon = content.icon;

  const [step, setStep] = useState<FormStep>('email');

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const [pending, setPending] = useState<PendingOperation>(null);

  const [challenge, setChallenge] = useState<AuthChallenge | null>(null);

  const [verificationClosed, setVerificationClosed] = useState(false);

  const [verifyRetryAt, setVerifyRetryAt] = useState(0);

  const [now, setNow] = useState(0);

  const [developmentConsent, setDevelopmentConsent] = useState(false);

  // Prevent overlapping authentication requests.
  const inFlight = useRef(false);

  /* ======================================
     TIMESTAMP-BASED COUNTDOWN
  ====================================== */

  useEffect(() => {
    if (step !== 'verification') return;

    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [step]);

  const resendSeconds = challenge
    ? Math.max(0, Math.ceil((challenge.resendAvailableAt - now) / 1000))
    : 0;

  const expirySeconds = challenge
    ? Math.max(0, Math.ceil((challenge.expiresAt - now) / 1000))
    : 0;

  const verifyRetrySeconds = Math.max(
    0,
    Math.ceil((verifyRetryAt - now) / 1000),
  );

  const expired = challenge !== null && expirySeconds === 0;

  const verificationUnavailable = expired || verificationClosed;

  /* ======================================
     REQUEST REAL OTP
  ====================================== */

  async function sendCode(
    normalizedEmail: string,
    operation: 'send' | 'resend',
  ) {
    if (!enabled || inFlight.current) {
      return;
    }

    inFlight.current = true;

    if (mode === 'register' && !developmentConsent) {
      setError('Please acknowledge the development notice before continuing.');

      return;
    }

    setPending(operation);
    setError('');

    try {
      const result = await requestOtp(
        normalizedEmail,
        mode,
        developmentConsent,
      );

      setEmail(normalizedEmail);
      setNow(Date.now());

      setChallenge(result);
      setCode('');

      setVerificationClosed(false);
      setStep('verification');

      notify({
        type: 'success',

        title:
          operation === 'resend' ? 'New code requested' : 'Check your inbox',

        message: 'Your verification email has been submitted for delivery.',
      });
    } catch (err) {
      const message = getAuthErrorMessage(err);

      setError(message);

      /* RESPECT SERVER-ISSUED RETRY TIMES */

      if (err instanceof AuthClientError && typeof err.retryAt === 'number') {
        const retryAt = err.retryAt;

        setNow(Date.now());

        setChallenge((previous) =>
          previous
            ? {
                ...previous,

                resendAvailableAt: Math.max(
                  previous.resendAvailableAt,
                  retryAt,
                ),
              }
            : previous,
        );
      }

      notify({
        type: 'error',
        title: 'Unable to request code',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  /* ======================================
     SUBMIT EMAIL
  ====================================== */

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!enabled || inFlight.current) return;

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || normalizedEmail.length > 254) {
      setError('Please enter a valid email address.');

      return;
    }

    await sendCode(normalizedEmail, 'send');
  }

  /* ======================================
     VERIFY REAL OTP
  ====================================== */

  async function handleVerifySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!enabled || inFlight.current || !challenge || verificationClosed) {
      return;
    }

    if (Date.now() >= challenge.expiresAt) {
      setNow(Date.now());

      setError('Your verification code has expired. Request a new code.');

      return;
    }

    if (Date.now() < verifyRetryAt) {
      setNow(Date.now());
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setError('Please enter the complete six-digit code.');

      return;
    }

    inFlight.current = true;

    setPending('verify');
    setError('');

    let navigating = false;

    try {
      const authenticated = await verifyOtp(
        email,
        mode,
        challenge.challengeId,
        code,
        developmentConsent,
      );

      setCode('');

      // The server has established the HttpOnly session cookie.
      // Investor and administrator accounts have separate workspaces.

      window.location.replace(
        authenticated.role === 'investor'
          ? '/dashboard'
          : '/admin/withdrawals',
      );

      navigating = true;
    } catch (err) {
      const message = getAuthErrorMessage(err);

      setError(message);

      if (err instanceof AuthClientError) {
        if (
          [
            'locked',
            'expired',
            'invalid_challenge',
            'challenge_unavailable',
            'account_unavailable',
          ].includes(err.reason)
        ) {
          setVerificationClosed(true);
          setCode('');
        }

        if (err.reason === 'rate_limited' && typeof err.retryAt === 'number') {
          setVerifyRetryAt(err.retryAt);
          setNow(Date.now());
        }
      }

      notify({
        type: 'error',
        title: 'Verification unsuccessful',
        message,
        durationMs: 6500,
      });
    } finally {
      if (!navigating) {
        inFlight.current = false;
        setPending(null);
      }
    }
  }

  /* ======================================
     RESEND VERIFICATION CODE
  ====================================== */

  async function handleResend() {
    if (
      !enabled ||
      inFlight.current ||
      !challenge ||
      Date.now() < challenge.resendAvailableAt
    ) {
      return;
    }

    await sendCode(email, 'resend');
  }

  /* ======================================
     CHANGE EMAIL ADDRESS
  ====================================== */

  function handleChangeEmail() {
    if (inFlight.current) return;

    setCode('');
    setError('');
    setChallenge(null);

    setVerificationClosed(false);
    setDevelopmentConsent(false);
    setVerifyRetryAt(0);
    setStep('email');
  }

  /* ======================================
     AUTHENTICATION INTERFACE
  ====================================== */

  return (
    <div>
      {/* DEVELOPMENT AVAILABILITY */}

      {!enabled && (
        <div
          role='status'
          className='
            mb-7 rounded-2xl border
            border-indigo-100 bg-primary-light/70
            px-4 py-3 text-xs leading-relaxed
            text-primary-hover
          '>
          {mode === 'login' ? 'Sign-in' : 'Registration'} is currently
          unavailable.
        </div>
      )}

      {/* STEP PROGRESS */}

      <div
        className='mb-8 flex gap-2'
        role='img'
        aria-label={step === 'email' ? 'Step 1 of 2' : 'Step 2 of 2'}>
        <div
          className='
            h-[3px] flex-1
            rounded-full bg-primary
          '
        />

        <div
          className={`
            h-[3px] flex-1 rounded-full
            transition-colors duration-300

            ${step === 'email' ? 'bg-border' : 'bg-primary'}
          `}
        />
      </div>

      {/* ==================================
          STEP ONE — EMAIL
      ================================== */}

      {step === 'email' && (
        <div key='email' className='netro-reveal'>
          <div
            className='
              flex size-16 items-center
              justify-center rounded-[22px]
              border border-indigo-100
              bg-primary-light text-primary
            '>
            <Icon size={31} strokeWidth={1.5} aria-hidden='true' />
          </div>

          <h1
            className='
              mt-7 text-balance
              text-[36px] font-semibold
              leading-[1.1]
              tracking-[-0.055em]
              sm:text-[42px]
            '>
            {content.title}
          </h1>

          <p
            className='
              mt-4 text-sm leading-[1.85]
              text-muted
            '>
            {content.description}
          </p>

          <form
            onSubmit={handleEmailSubmit}
            aria-busy={pending !== null}
            className='mt-9'>
            <label
              htmlFor={`${mode}-email`}
              className='
                mb-2.5 block
                text-sm font-medium
              '>
              Email address
            </label>

            <div className='relative'>
              <Mail
                aria-hidden='true'
                size={19}
                strokeWidth={1.7}
                className='
                  pointer-events-none absolute
                  left-4 top-1/2
                  -translate-y-1/2 text-muted
                '
              />

              <input
                id={`${mode}-email`}
                name='email'
                type='email'
                autoComplete='email'
                autoCapitalize='none'
                spellCheck={false}
                placeholder='you@example.com'
                maxLength={254}
                required
                disabled={!enabled || pending !== null}
                value={email}
                aria-describedby={error ? `${mode}-email-error` : undefined}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError('');
                }}
                className='
                  h-14 w-full rounded-[18px]
                  border border-border
                  bg-surface/70 pl-12 pr-4
                  text-base outline-none
                  transition-colors
                  placeholder:text-muted/70
                  focus:border-primary
                  focus:ring-4 focus:ring-primary/10
                  disabled:opacity-60
                '
              />
            </div>

            {error && (
              <p
                id={`${mode}-email-error`}
                role='alert'
                className='
                  mt-3 text-xs leading-relaxed
                  text-red-600
                '>
                {error}
              </p>
            )}

            <LiquidButton
              type='submit'
              loading={pending === 'send'}
              loadingLabel='Requesting code...'
              disabled={
                !enabled ||
                pending !== null ||
                (mode === 'register' && !developmentConsent)
              }
              className='mt-5 w-full'>
              {content.submitLabel}

              <ArrowUpRight size={17} />
            </LiquidButton>

            {/* REGISTRATION DEVELOPMENT ACKNOWLEDGEMENT */}

            {mode === 'register' && (
              <label
                className='
      mt-5 flex cursor-pointer
      items-start gap-3
      rounded-[18px] border
      border-border bg-surface/70
      p-4 transition-colors
      hover:border-indigo-200
    '>
                <input
                  type='checkbox'
                  name='developmentConsent'
                  required
                  checked={developmentConsent}
                  disabled={!enabled || pending !== null}
                  onChange={(event) => {
                    setDevelopmentConsent(event.target.checked);

                    setError('');
                  }}
                  className='
        mt-0.5 size-4 shrink-0
        cursor-pointer accent-primary
      '
                />

                <span>
                  <span
                    className='
          block text-xs font-semibold
          text-foreground
        '>
                    Development access
                  </span>

                  <span
                    className='
          mt-1 block text-xs
          leading-relaxed text-muted
        '>
                    I understand that Netro AI is currently a development
                    platform. Deposits, withdrawals and investment operations
                    are not enabled.
                  </span>
                </span>
              </label>
            )}
          </form>

          {/* PASSWORDLESS ACCESS */}

          <div
            className='
              mt-6 flex items-start gap-2.5
              rounded-2xl bg-surface
              px-4 py-3.5
            '>
            <ShieldCheck
              size={18}
              className='
                mt-0.5 shrink-0 text-primary
              '
            />

            <p
              className='
                text-xs leading-relaxed text-muted
              '>
              No password required. Netro AI uses email verification to
              establish account access.
            </p>
          </div>

          {/* AUTHENTICATION NAVIGATION */}

          <p
            className='
              mt-8 border-t border-border/70
              pt-6 text-center text-xs text-muted
            '>
            {content.alternateQuestion}{' '}
            {pending ? (
              <span className='font-medium text-muted'>
                {content.alternateLabel}
              </span>
            ) : (
              <Link
                href={content.alternateHref}
                className='
                  font-medium text-primary
                  transition-colors
                  hover:text-primary-hover
                  hover:underline
                '>
                {content.alternateLabel}
              </Link>
            )}
          </p>
        </div>
      )}

      {/* ==================================
          STEP TWO — REAL OTP VERIFICATION
      ================================== */}

      {step === 'verification' && (
        <div key='verification' className='netro-reveal'>
          <button
            type='button'
            onClick={handleChangeEmail}
            disabled={pending !== null}
            className='
              mb-7 inline-flex items-center
              gap-2 text-xs font-medium
              text-muted transition-colors
              hover:text-primary
              disabled:opacity-50
            '>
            <ArrowLeft size={16} />
            Change email address
          </button>

          <div
            className='
              flex size-16 items-center
              justify-center rounded-[22px]
              border border-indigo-100
              bg-primary-light text-primary
            '>
            <MailCheck size={30} strokeWidth={1.5} aria-hidden='true' />
          </div>

          <h1
            className='
              mt-7 text-[36px]
              font-semibold leading-tight
              tracking-[-0.055em]
              sm:text-[42px]
            '>
            {content.verificationTitle}
          </h1>

          <p
            className='
              mt-4 text-sm leading-[1.85]
              text-muted
            '>
            Enter the six-digit verification code sent to your email address.
          </p>

          <p
            className='
              mt-2 break-all text-sm
              font-medium text-foreground
            '>
            {email}
          </p>

          <form
            onSubmit={handleVerifySubmit}
            aria-busy={pending !== null}
            className='mt-9'>
            <label
              htmlFor={`${mode}-otp`}
              className='
                mb-3 block text-sm font-medium
              '>
              Verification code
            </label>

            <OtpInput
              id={`${mode}-otp`}
              value={code}
              onChange={(value) => {
                setCode(value);
                setError('');
              }}
              disabled={
                !enabled ||
                pending !== null ||
                verificationUnavailable ||
                verifyRetrySeconds > 0
              }
              invalid={Boolean(error)}
              describedBy={`${mode}-otp-description`}
              focusOnMount
            />

            <div id={`${mode}-otp-description`}>
              {error && (
                <p
                  role='alert'
                  className='
                    mt-3 text-xs
                    leading-relaxed text-red-600
                  '>
                  {error}
                </p>
              )}

              {/* SERVER-ISSUED CODE EXPIRATION */}

              <div
                className='
                  mt-4 flex items-center
                  justify-center gap-2
                  text-xs text-muted
                '>
                <Clock size={14} />

                <span>
                  {expired
                    ? 'Verification code expired'
                    : verificationClosed
                      ? 'Request a new verification code'
                      : `Code expires in ${formatCountdown(expirySeconds)}`}
                </span>
              </div>

              {verifyRetrySeconds > 0 && (
                <p
                  className='
                    mt-2 text-center
                    text-xs text-muted
                  '>
                  Verification available in{' '}
                  {formatCountdown(verifyRetrySeconds)}
                </p>
              )}
            </div>

            <LiquidButton
              type='submit'
              loading={pending === 'verify'}
              loadingLabel='Verifying code...'
              disabled={
                !enabled ||
                pending !== null ||
                verificationUnavailable ||
                verifyRetrySeconds > 0 ||
                code.length !== 6
              }
              className='mt-6 w-full'>
              {content.verificationLabel}

              <ArrowUpRight size={17} />
            </LiquidButton>
          </form>

          {/* SERVER-CONTROLLED RESEND */}

          <div
            className='
              mt-6 flex flex-wrap items-center
              justify-center gap-1.5
              text-xs text-muted
            '>
            <span>Didn't receive the code?</span>

            <button
              type='button'
              disabled={!enabled || pending !== null || resendSeconds > 0}
              onClick={handleResend}
              className='
                font-medium text-primary
                transition-colors
                hover:text-primary-hover
                disabled:cursor-not-allowed
                disabled:text-muted
              '>
              {pending === 'resend'
                ? 'Requesting code...'
                : resendSeconds > 0
                  ? `Resend in ${formatCountdown(resendSeconds)}`
                  : 'Resend code'}
            </button>
          </div>

          <p
            className='
              mt-3 text-center text-[11px]
              leading-relaxed text-muted
            '>
            Check your spam or junk folder if the email hasn't arrived.
          </p>

          {/* SECURITY NOTICE */}

          <div
            className='
              mt-8 flex items-start gap-2.5
              border-t border-border/70 pt-6
            '>
            <ShieldCheck size={18} className='shrink-0 text-primary' />

            <p
              className='
                text-xs leading-relaxed text-muted
              '>
              Never share your authentication code with anyone. Netro AI support
              will never ask for your OTP.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
