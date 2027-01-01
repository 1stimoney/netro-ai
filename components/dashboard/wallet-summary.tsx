'use client';

import { useState } from 'react';
import Link from 'next/link';

import { useQuery } from 'convex/react';
import { ArrowUpRight } from 'lucide-react';

import { api } from '@/convex/_generated/api';

import { LiquidSkeleton } from '@/components/liquid/liquid-loading';

import WalletBalanceCard from '@/components/wallet/wallet-balance-card';

export default function WalletSummary() {
  const [visible, setVisible] = useState(true);

  const data = useQuery(api.wallet.provisioning.current, {});

  return (
    <section
      aria-labelledby='wallet-summary-heading'
      className='netro-reveal min-w-0'>
      <div className='mb-4 flex items-center justify-between gap-3'>
        <h2
          id='wallet-summary-heading'
          className='text-[23px] font-semibold tracking-[-0.04em] sm:text-[26px]'>
          Financial overview
        </h2>

        <Link
          href='/wallet'
          prefetch={false}
          className='inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary-hover'>
          {data?.status === 'not_provisioned'
            ? 'Prepare wallet'
            : 'View wallet'}

          <ArrowUpRight size={14} aria-hidden='true' />
        </Link>
      </div>

      {data === undefined ? (
        <LiquidSkeleton className='h-[350px] rounded-[30px]' />
      ) : (
        <WalletBalanceCard
          data={data}
          visible={visible}
          onToggleVisibility={() => setVisible((previous) => !previous)}
        />
      )}
    </section>
  );
}
