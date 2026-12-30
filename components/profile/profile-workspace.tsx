'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from 'convex/react';

import {
  UserRound,
  UserRoundPen,
  Camera,
  MailCheck,
  ShieldCheck,
  ScanFace,
  CalendarDays,
  Bell,
  Activity,
  Settings,
  Headphones,
  ChevronRight,
  LockKeyhole,
  LogOut,
  Fingerprint,
  type LucideIcon,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import { signOut } from '@/lib/auth/auth-client';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';
import { useConfirm } from '@/components/liquid/liquid-confirm';

import ProfileAvatar from './profile-avatar';
import ProfileCompletion from './profile-completion';

/* ========================================
   PROFILE SETTINGS
======================================== */

interface SettingsItem {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string | null;
}

const settingsItems: SettingsItem[] = [
  {
    title: 'Personal information',
    description: 'Name, birth date and residential details',
    icon: UserRound,
    href: '/profile/personal-information',
  },
  {
    title: 'Profile photo',
    description: 'Manage your account photograph',
    icon: Camera,
    href: '/profile/photo',
  },
  {
    title: 'Identity verification',
    description: 'KYC document submission',
    icon: ScanFace,
    href: null,
  },
  {
    title: 'Account security',
    description: 'Manage authenticated sessions',
    icon: ShieldCheck,
    href: null,
  },
  {
    title: 'Notifications',
    description: 'View your account alerts',
    icon: Bell,
    href: '/notifications',
  },
  {
    title: 'Account activity',
    description: 'Review your account history',
    icon: Activity,
    href: '/activity',
  },
  {
    title: 'Preferences',
    description: 'Personalize your experience',
    icon: Settings,
    href: null,
  },
  {
    title: 'Help and support',
    description: 'Support services',
    icon: Headphones,
    href: null,
  },
];

const cardClassName = `
  glass-card rounded-[26px]
  border border-border bg-white/90
`;

/* ========================================
   PROFILE UTILITIES
======================================== */

function formatMembershipDate(timestamp: number) {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 'Unavailable';
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/* ========================================
   LOADING STATE
======================================== */

function ProfileSkeleton() {
  return (
    <section
      aria-busy='true'
      aria-label='Loading your profile'
      className='space-y-6'>
      <LiquidSkeleton className='h-10 w-48' />
      <LiquidSkeleton className='h-4 w-72 max-w-full' />

      <div className='grid gap-6 lg:grid-cols-2'>
        <div className='space-y-5'>
          <LiquidSkeleton className='h-[360px] rounded-[28px]' />
          <LiquidSkeleton className='h-[430px] rounded-[26px]' />
        </div>

        <div className='space-y-3'>
          {Array.from({ length: 8 }).map((_, index) => (
            <LiquidSkeleton key={index} className='h-[72px] rounded-[18px]' />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ========================================
   SETTINGS NAVIGATION ROW
======================================== */

function SettingsRow({ item }: { item: SettingsItem }) {
  const Icon = item.icon;
  const available = item.href !== null;

  const content = (
    <>
      <div
        className={`
          flex size-11 shrink-0 items-center
          justify-center rounded-[15px]
          ${
            available
              ? 'bg-primary-light text-primary'
              : 'bg-gray-100 text-gray-400'
          }
        `}>
        <Icon size={21} strokeWidth={1.7} aria-hidden='true' />
      </div>

      <div className='min-w-0 flex-1'>
        <p className='text-sm font-medium'>{item.title}</p>

        <p className='mt-1 text-[11px] leading-relaxed text-muted'>
          {item.description}
        </p>

        {!available && (
          <p className='mt-1 text-[10px] text-muted'>Not yet available</p>
        )}
      </div>

      {available ? (
        <ChevronRight
          size={17}
          aria-hidden='true'
          className='shrink-0 text-muted'
        />
      ) : (
        <LockKeyhole
          size={15}
          aria-hidden='true'
          className='shrink-0 text-gray-400'
        />
      )}
    </>
  );

  const rowClassName =
    'group flex w-full items-center gap-3 px-4 py-4 text-left sm:px-5';

  if (item.href === null) {
    return <div className={rowClassName}>{content}</div>;
  }

  return (
    <Link
      href={item.href}
      prefetch={false}
      className={`
        ${rowClassName}
        transition-colors
        hover:bg-primary-light/40
        focus-visible:outline-2
        focus-visible:outline-offset-[-2px]
        focus-visible:outline-primary
      `}>
      {content}
    </Link>
  );
}

/* ========================================
   PERSONAL INFORMATION ROW
======================================== */

function InformationRow({ label, value }: { label: string; value: string }) {
  return (
    <div className='grid min-w-0 gap-1.5 py-4 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start sm:gap-4'>
      <dt className='text-xs text-muted'>{label}</dt>

      <dd className='min-w-0 break-words text-sm font-medium [overflow-wrap:anywhere] sm:text-right'>
        {value}
      </dd>
    </div>
  );
}

/* ========================================
   NETRO AI — PROFILE WORKSPACE
======================================== */

export default function ProfileWorkspace() {
  const { notify } = useLiquid();
  const { confirm } = useConfirm();

  const investor = useQuery(api.auth.identity.current, {});

  const [loggingOut, setLoggingOut] = useState(false);

  const logoutInFlight = useRef(false);

  /* CONFIRMED LOGOUT */

  async function handleLogout() {
    if (logoutInFlight.current) return;

    logoutInFlight.current = true;

    let navigating = false;

    try {
      const approved = await confirm({
        title: 'Sign out of Netro AI?',
        description:
          "Your current session will be ended. You'll need to verify your email again to access your account.",
        variant: 'danger',
        confirmLabel: 'Sign out',
        cancelLabel: 'Stay signed in',
      });

      if (!approved) return;

      setLoggingOut(true);

      await signOut();

      window.location.replace('/login');
      navigating = true;
    } catch {
      notify({
        type: 'error',
        title: 'Unable to sign out',
        message: 'Your session could not be ended. Please try again.',
        durationMs: 6500,
      });
    } finally {
      if (!navigating) {
        logoutInFlight.current = false;
        setLoggingOut(false);
      }
    }
  }

  if (investor === undefined) {
    return <ProfileSkeleton />;
  }

  if (investor === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Your account information is unavailable.
      </p>
    );
  }

  const firstName = investor.firstName?.trim();
  const lastName = investor.lastName?.trim();

  const displayName =
    [firstName, lastName].filter(Boolean).join(' ') || 'Investor';

  const membershipDate = formatMembershipDate(investor.createdAt);

  const accountActive = investor.status === 'active';

  return (
    <div className='mx-auto w-full min-w-0 max-w-[1080px] space-y-7 lg:space-y-9'>
      {/* PAGE INTRODUCTION */}

      <section className='netro-reveal'>
        <div className='flex items-center gap-2 text-xs font-medium text-primary'>
          <Fingerprint size={16} aria-hidden='true' />
          Personal workspace
        </div>

        <h1 className='mt-3 text-[36px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>
          Your profile
        </h1>

        <p className='mt-3 max-w-lg text-sm leading-relaxed text-muted'>
          Manage your identity, account and preferences.
        </p>
      </section>

      {/* RESPONSIVE PROFILE GRID */}

      <div className='grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]'>
        {/* LEFT COLUMN */}

        <div className='min-w-0 space-y-5'>
          {/* ACCOUNT IDENTITY CARD */}

          <section
            aria-label='Account identity'
            className={`
              ${cardClassName}
              netro-visual-reveal relative
              isolate overflow-hidden p-6 sm:p-8
            `}>
            <div
              aria-hidden='true'
              className='pointer-events-none absolute left-1/2 top-0 -z-10 size-64 -translate-x-1/2 rounded-full bg-indigo-100/60 blur-[80px]'
            />

            <div className='flex flex-col items-center text-center'>
              <div className='relative'>
                <div
                  aria-hidden='true'
                  className='absolute -inset-2 rounded-full border border-dashed border-indigo-200'
                />

                <ProfileAvatar
                  firstName={investor.firstName}
                  lastName={investor.lastName}
                  size='large'
                />

                <Link
                  href='/profile/photo'
                  prefetch={false}
                  aria-label='Change profile photo'
                  className='absolute -bottom-0.5 -right-0.5 flex size-9 items-center justify-center rounded-full border-2 border-white bg-foreground text-white shadow-sm hover:bg-primary focus-visible:ring-2 focus-visible:ring-primary'>
                  <Camera size={17} aria-hidden='true' />
                </Link>
              </div>

              <h2 className='mt-6 w-full break-words text-[27px] font-semibold tracking-[-0.045em] [overflow-wrap:anywhere]'>
                {displayName}
              </h2>

              <p className='mt-2 w-full text-xs leading-relaxed text-muted [overflow-wrap:anywhere]'>
                {investor.email}
              </p>

              <div
                className={`
                  mt-4 inline-flex items-center gap-1.5
                  rounded-full px-3 py-2
                  text-[11px] font-medium
                  ${
                    investor.emailVerified
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-gray-100 text-muted'
                  }
                `}>
                <MailCheck size={15} aria-hidden='true' />

                {investor.emailVerified
                  ? 'Email verified'
                  : 'Email not verified'}
              </div>

              <Link
                href='/profile/personal-information'
                prefetch={false}
                className='mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-indigo-100 bg-primary-light/70 px-5 py-2.5 text-xs font-semibold text-primary hover:bg-indigo-100 focus-visible:ring-2 focus-visible:ring-primary'>
                <UserRoundPen size={15} aria-hidden='true' />
                Edit profile
              </Link>

              <div className='mt-7 grid w-full grid-cols-2 divide-x divide-border border-t border-border pt-5'>
                <div className='px-2'>
                  <p className='text-xs text-muted'>Account status</p>

                  <p
                    className={`mt-2 text-sm font-semibold ${accountActive ? 'text-emerald-700' : 'text-foreground'}`}>
                    {accountActive ? 'Active' : 'Unavailable'}
                  </p>
                </div>

                <div className='px-2'>
                  <p className='text-xs text-muted'>Profile setup</p>

                  <p
                    className={`mt-2 text-sm font-semibold ${investor.profileCompleted ? 'text-emerald-700' : 'text-foreground'}`}>
                    {investor.profileCompleted ? 'Complete' : 'Incomplete'}
                  </p>
                </div>
              </div>

              <div className='mt-5 inline-flex items-center gap-1.5 text-[11px] text-muted'>
                <CalendarDays size={13} aria-hidden='true' />
                Member since {membershipDate}
              </div>
            </div>
          </section>

          {/* LIVE PROFILE COMPLETION */}

          <ProfileCompletion variant='full' />

          {/* KYC AVAILABILITY */}

          <section
            aria-labelledby='kyc-heading'
            className='netro-reveal rounded-[24px] border border-indigo-100 bg-primary-light/70 p-5'>
            <div className='flex items-start gap-3'>
              <div className='flex size-12 shrink-0 items-center justify-center rounded-[17px] bg-white/80 text-primary'>
                <ScanFace size={25} strokeWidth={1.6} aria-hidden='true' />
              </div>

              <div className='min-w-0 flex-1'>
                <h2 id='kyc-heading' className='text-sm font-semibold'>
                  Identity verification
                </h2>

                <p className='mt-2 text-xs leading-[1.75] text-muted'>
                  KYC verification will be required before accessing eligible
                  financial services.
                </p>

                <div className='mt-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-primary'>
                  <LockKeyhole size={13} aria-hidden='true' />
                  Not yet available
                </div>
              </div>
            </div>
          </section>

          {/* SECURITY NOTICE */}

          <div className='flex items-start gap-2.5 rounded-[20px] border border-border bg-white/70 p-4'>
            <ShieldCheck
              size={19}
              aria-hidden='true'
              className='mt-0.5 shrink-0 text-primary'
            />

            <p className='text-[11px] leading-relaxed text-muted'>
              Never share your email verification code or account credentials
              with anyone.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN */}

        <div className='min-w-0 space-y-6'>
          {/* ACCOUNT SETTINGS */}

          <section aria-labelledby='settings-heading' className='netro-reveal'>
            <div className='mb-4'>
              <h2
                id='settings-heading'
                className='text-[23px] font-semibold tracking-[-0.04em] sm:text-[26px]'>
                Account settings
              </h2>

              <p className='mt-1 text-xs text-muted'>
                Manage your Netro AI experience.
              </p>
            </div>

            <ul
              className={`${cardClassName} overflow-hidden divide-y divide-border/70`}>
              {settingsItems.map((item) => (
                <li key={item.title}>
                  <SettingsRow item={item} />
                </li>
              ))}
            </ul>
          </section>

          {/* PERSONAL INFORMATION SUMMARY */}

          <section
            id='personal-information'
            aria-labelledby='personal-information-heading'
            className='netro-reveal scroll-mt-28'>
            <div className='mb-4 flex flex-wrap items-center justify-between gap-3'>
              <div>
                <h2
                  id='personal-information-heading'
                  className='text-[23px] font-semibold tracking-[-0.04em] sm:text-[26px]'>
                  Personal information
                </h2>

                <p className='mt-1 text-xs text-muted'>
                  Your registered account details.
                </p>
              </div>

              <Link
                href='/profile/personal-information'
                prefetch={false}
                className='inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary-hover'>
                <UserRoundPen size={15} aria-hidden='true' />
                Edit
              </Link>
            </div>

            <div className={`${cardClassName} px-5`}>
              <dl className='divide-y divide-border/70'>
                <InformationRow
                  label='First name'
                  value={firstName || 'Not provided'}
                />

                <InformationRow
                  label='Last name'
                  value={lastName || 'Not provided'}
                />

                <InformationRow label='Email address' value={investor.email} />

                <InformationRow
                  label='Account type'
                  value='Personal investor'
                />

                <InformationRow label='Member since' value={membershipDate} />

                <InformationRow
                  label='Profile status'
                  value={investor.profileCompleted ? 'Complete' : 'Incomplete'}
                />
              </dl>
            </div>

            <p className='mt-3 text-[11px] leading-relaxed text-muted'>
              Open Personal information to view or update your date of birth,
              gender and residential address.
            </p>
          </section>

          {/* SECURE LOGOUT */}

          <section
            aria-label='Account session'
            className='netro-reveal rounded-[24px] border border-red-100 bg-white/90 p-5'>
            <h2 className='text-sm font-semibold'>Account session</h2>

            <p className='mt-2 text-xs leading-relaxed text-muted'>
              Sign out securely when you finish using your Netro AI account.
            </p>

            <LiquidButton
              variant='danger'
              loading={loggingOut}
              loadingLabel='Signing out...'
              onClick={handleLogout}
              className='mt-4 w-full'>
              <LogOut size={17} aria-hidden='true' />
              Sign out
            </LiquidButton>
          </section>
        </div>
      </div>

      <p className='border-t border-border/70 pt-5 text-center text-[11px] leading-relaxed text-muted'>
        Netro AI · Personal investor account
      </p>
    </div>
  );
}
