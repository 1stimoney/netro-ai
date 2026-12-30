import { ChartNoAxesCombined, Wallet, Activity, UserRound } from 'lucide-react';

import { LiquidEmpty } from '@/components/liquid/liquid-empty';

/* ========================================
   NETRO AI — WORKSPACE SECTIONS
======================================== */

const sections = {
  invest: {
    title: 'Investments',
    description: 'Discover investment opportunities and manage your portfolio.',
    icon: ChartNoAxesCombined,
    emptyType: 'investments',
    emptyTitle: 'Investment workspace',
    emptyDescription: 'Investment features are currently being developed.',
  },

  wallet: {
    title: 'Your wallet',
    description: 'Manage your digital assets and funding activity.',
    icon: Wallet,
    emptyType: 'wallet',
    emptyTitle: 'Wallet infrastructure',
    emptyDescription: 'Digital wallet functionality is not enabled yet.',
  },

  activity: {
    title: 'Activity',
    description: 'Keep track of your transactions and account activity.',
    icon: Activity,
    emptyType: 'activity',
    emptyTitle: 'Activity workspace',
    emptyDescription:
      'Transaction and activity history will become available when the relevant services are enabled.',
  },

  profile: {
    title: 'Your profile',
    description: 'Manage your personal information and account preferences.',
    icon: UserRound,
    emptyType: 'default',
    emptyTitle: 'Profile management',
    emptyDescription:
      'Profile editing, identity verification and account security settings are currently being developed.',
  },
} as const;

type WorkspaceSection = keyof typeof sections;

/* ========================================
   WORKSPACE DEVELOPMENT PLACEHOLDER
======================================== */

export default function WorkspacePlaceholder({
  section,
}: {
  section: WorkspaceSection;
}) {
  const content = sections[section];
  const Icon = content.icon;

  return (
    <section className='netro-reveal'>
      {/* SECTION HEADING */}

      <div
        className='
          flex size-12 items-center
          justify-center rounded-[18px]
          bg-primary-light text-primary
        '>
        <Icon size={25} strokeWidth={1.7} aria-hidden='true' />
      </div>

      <h1
        className='
          mt-5 text-[36px]
          font-semibold leading-tight
          tracking-[-0.055em]
          sm:text-[44px]
        '>
        {content.title}
      </h1>

      <p
        className='
          mt-3 max-w-xl
          text-sm leading-relaxed text-muted
        '>
        {content.description}
      </p>

      {/* DEVELOPMENT STATE */}

      <div
        className='
          glass-card mt-8
          rounded-[28px] border
          border-border px-5 py-12
          sm:px-8 sm:py-16
        '>
        <LiquidEmpty
          type={content.emptyType}
          title={content.emptyTitle}
          description={content.emptyDescription}
        />
      </div>

      <p
        className='
          mt-5 text-center
          text-xs text-muted
        '>
        Development workspace
      </p>
    </section>
  );
}
