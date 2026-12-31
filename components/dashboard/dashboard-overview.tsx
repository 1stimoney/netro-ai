'use client';

import Link from 'next/link';
import { useQuery } from 'convex/react';

import {
  Sparkles,
  ArrowUpRight,
  MailCheck,
  ShieldCheck,
  UserRound,
  ScanFace,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidCore, LiquidSkeleton } from '@/components/liquid/liquid-loading';

import type { WalletSummaryData } from '@/lib/wallet/types';

import ProfileCompletion from '@/components/profile/profile-completion';

import WalletSummary from './wallet-summary';
import QuickActions from './quick-actions';
import PortfolioOverview from './portfolio-overview';
import RecentActivity from './recent-activity';
import { getVerificationStatusLabel } from '@/components/kyc/verification_status';

/* ========================================
   DASHBOARD CONFIGURATION
======================================== */

const unavailableWallet: WalletSummaryData = {
  status: 'unavailable',
  availableBalance: null,
  totalInvested: null,
  investmentReturns: null,
};

const dashboardGridClassName = `
  grid min-w-0 grid-cols-1 items-start gap-7
  xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]
  xl:gap-6
`;

interface AccountOverviewProps {
  investor: {
    email: string;
    emailVerified: boolean;
    profileCompleted: boolean;
    status: string;
  };
}

/* ========================================
   DASHBOARD LOADING STATE
======================================== */

function DashboardSkeleton() {
  return (
    <section
      aria-busy='true'
      aria-label='Loading dashboard'
      className='space-y-8'>
      <div className='space-y-3'>
        <LiquidSkeleton className='h-4 w-36' />
        <LiquidSkeleton className='h-10 w-72 max-w-full' />
        <LiquidSkeleton className='h-4 w-80 max-w-full' />
      </div>

      {/* WALLET AND QUICK ACTIONS */}

      <div className={dashboardGridClassName}>
        <div className='space-y-4'>
          <LiquidSkeleton className='h-6 w-40' />
          <LiquidSkeleton className='h-[360px] rounded-[30px]' />
        </div>

        <div className='space-y-4'>
          <LiquidSkeleton className='h-6 w-32' />

          <div className='grid grid-cols-2 gap-3 min-[480px]:grid-cols-4 xl:grid-cols-2'>
            {Array.from({ length: 4 }).map((_, index) => (
              <LiquidSkeleton
                key={index}
                className='h-[132px] rounded-[24px]'
              />
            ))}
          </div>
        </div>
      </div>

      {/* PROFILE COMPLETION */}

      <LiquidSkeleton className='h-[220px] rounded-[26px]' />

      {/* PORTFOLIO AND ACTIVITY */}

      <div className={dashboardGridClassName}>
        <div className='space-y-4'>
          <LiquidSkeleton className='h-6 w-40' />

          <div className='grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-2'>
            {Array.from({ length: 4 }).map((_, index) => (
              <LiquidSkeleton
                key={index}
                className='h-[160px] rounded-[24px]'
              />
            ))}
          </div>

          <LiquidSkeleton className='h-20 rounded-[20px]' />
        </div>

        <div className='space-y-4'>
          <LiquidSkeleton className='h-6 w-40' />

          <div className='flex flex-wrap gap-2'>
            {Array.from({ length: 6 }).map((_, index) => (
              <LiquidSkeleton key={index} className='h-9 w-20 rounded-full' />
            ))}
          </div>

          <LiquidSkeleton className='h-40 rounded-[24px]' />
        </div>
      </div>

      <LiquidSkeleton className='h-56 rounded-[28px]' />

      {/* ACCOUNT OVERVIEW */}

      <div className='space-y-4'>
        <LiquidSkeleton className='h-6 w-32' />

        <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
          {Array.from({ length: 4 }).map((_, index) => (
            <LiquidSkeleton key={index} className='h-40 rounded-[24px]' />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ========================================
   PERSONALIZED GREETING
======================================== */

function DashboardGreeting({ firstName }: { firstName: string | null }) {
  const name = firstName?.trim();

  return (
    <section className='netro-reveal min-w-0'>
      <div className='flex items-center gap-2 text-xs font-medium text-primary'>
        <Sparkles size={15} strokeWidth={1.8} aria-hidden='true' />
        Your personal workspace
      </div>

      <h1 className='mt-3 break-words text-balance text-[34px] font-semibold leading-[1.12] tracking-[-0.055em] sm:text-[44px] lg:text-[48px]'>
        {name ? `Welcome, ${name}.` : 'Welcome to Netro AI.'}
      </h1>

      <p className='mt-3 max-w-xl text-sm leading-relaxed text-muted'>
        Your account, investments and financial activity in one place.
      </p>
    </section>
  );
}

/* ========================================
   NETRO INTELLIGENCE CARD
======================================== */

function IntelligenceCard() {
  return (
    <section
      aria-labelledby='intelligence-heading'
      className='netro-visual-reveal relative isolate grid overflow-hidden rounded-[28px] border border-indigo-100 bg-primary-light/70 p-5 sm:p-7 min-[480px]:grid-cols-[minmax(0,1fr)_auto] min-[480px]:items-center'>
      <div
        aria-hidden='true'
        className='pointer-events-none absolute -right-20 -top-24 -z-10 size-72 rounded-full bg-indigo-200/60 blur-[90px]'
      />

      <div
        aria-hidden='true'
        className='pointer-events-none absolute -bottom-24 left-1/3 -z-10 size-56 rounded-full bg-violet-100/70 blur-[80px]'
      />

      <div className='min-w-0'>
        <div className='inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-white/70 px-3 py-2 text-[11px] font-medium text-primary'>
          <Sparkles size={14} aria-hidden='true' />
          Netro Intelligence
        </div>

        <h2
          id='intelligence-heading'
          className='mt-4 max-w-xl text-balance text-[27px] font-semibold leading-[1.15] tracking-[-0.045em] sm:text-[34px]'>
          Intelligence meets opportunity.
        </h2>

        <p className='mt-3 max-w-md text-xs leading-[1.8] text-muted sm:text-sm'>
          Explore your personal workspace as new Netro AI services become
          available.
        </p>

        <Link
          href='/invest'
          prefetch={false}
          className='mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2'>
          Explore investments
          <ArrowUpRight size={15} aria-hidden='true' />
        </Link>
      </div>

      <div
        aria-hidden='true'
        className='flex items-center justify-center pt-5 min-[480px]:pl-5 min-[480px]:pt-0 sm:pl-8'>
        <div className='relative flex size-[144px] items-center justify-center rounded-full border border-white/90 bg-white/40 sm:size-[180px]'>
          <LiquidCore size={130} />
        </div>
      </div>
    </section>
  );
}

/* ========================================
   LIVE ACCOUNT OVERVIEW
======================================== */

function AccountOverview({ investor }: AccountOverviewProps) {
  const verification = useQuery(api.kyc.applications.current, {});

  const accountCards = [
    {
      label: 'Email address',
      value: investor.emailVerified ? 'Verified' : 'Not verified',
      description: investor.email,
      icon: MailCheck,
      positive: investor.emailVerified,
    },
    {
      label: 'Profile setup',
      value: investor.profileCompleted ? 'Complete' : 'Incomplete',
      description: investor.profileCompleted
        ? 'Your required profile information is complete.'
        : 'Complete your personal information.',
      icon: UserRound,
      positive: investor.profileCompleted,
    },
    {
      label: 'Account status',
      value: investor.status === 'active' ? 'Active' : 'Unavailable',
      description: 'Your current platform account status.',
      icon: ShieldCheck,
      positive: investor.status === 'active',
    },
    {
      label: 'Identity verification',

      value:
        verification === undefined
          ? 'Loading...'
          : verification === null
            ? 'Unavailable'
            : getVerificationStatusLabel(
                verification.status,
                verification.snapshotCurrent,
              ),

      description:
        verification?.status === 'submitted'
          ? 'Application recorded. Awaiting review.'
          : 'Manage your verification from your profile.',

      icon: ScanFace,

      positive: false,
    },
  ];

  return (
    <section aria-labelledby='account-heading' className='netro-reveal min-w-0'>
      <div className='mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2'>
        <div>
          <h2
            id='account-heading'
            className='text-[23px] font-semibold tracking-[-0.04em] sm:text-[26px]'>
            Your account
          </h2>

          <p className='mt-1 text-xs text-muted'>Account access and setup.</p>
        </div>

        <Link
          href='/profile'
          prefetch={false}
          className='inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover'>
          View profile
          <ArrowUpRight size={14} aria-hidden='true' />
        </Link>
      </div>

      <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
        {accountCards.map((card) => {
          const Icon = card.icon;

          return (
            <article
              key={card.label}
              className='glass-card min-w-0 rounded-[24px] border border-border bg-white/90 p-4 transition-colors hover:border-indigo-200 sm:p-5'>
              <div className='flex size-10 items-center justify-center rounded-[14px] bg-primary-light text-primary'>
                <Icon size={21} strokeWidth={1.7} aria-hidden='true' />
              </div>

              <p className='mt-4 text-xs leading-relaxed text-muted'>
                {card.label}
              </p>

              <h3
                className={`mt-2 break-words text-base font-semibold tracking-[-0.025em] sm:text-lg ${card.positive ? 'text-emerald-700' : 'text-foreground'}`}>
                {card.value}
              </h3>

              <p className='mt-2 text-[11px] leading-relaxed text-muted [overflow-wrap:anywhere] sm:text-xs'>
                {card.description}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/* ========================================
   NETRO AI — MAIN DASHBOARD
======================================== */

export default function DashboardOverview() {
  const investor = useQuery(api.auth.identity.current, {});

  if (investor === undefined) {
    return <DashboardSkeleton />;
  }

  if (investor === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Account information is unavailable.
      </p>
    );
  }

  return (
    <div className='mx-auto w-full min-w-0 max-w-[1320px] space-y-8 lg:space-y-10'>
      {/* PERSONALIZED GREETING */}

      <DashboardGreeting firstName={investor.firstName} />

      {/* FINANCIAL OVERVIEW */}

      <div className={dashboardGridClassName}>
        <div className='min-w-0'>
          <WalletSummary data={unavailableWallet} />
        </div>

        <div className='min-w-0'>
          <QuickActions />
        </div>
      </div>

      {/* LIVE PROFILE COMPLETION */}

      <ProfileCompletion variant='compact' />

      {/* PORTFOLIO AND ACTIVITY */}

      <div className={dashboardGridClassName}>
        <div className='min-w-0'>
          <PortfolioOverview />
        </div>

        <div className='min-w-0'>
          <RecentActivity variant='dashboard' />
        </div>
      </div>

      {/* NETRO INTELLIGENCE */}

      <IntelligenceCard />

      {/* ACCOUNT OVERVIEW */}

      <AccountOverview investor={investor} />

      <p className='border-t border-border/70 pt-5 text-center text-[11px] leading-relaxed text-muted'>
        Development workspace. Financial operations are not enabled.
      </p>
    </div>
  );
}
