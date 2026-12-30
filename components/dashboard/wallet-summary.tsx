'use client';

import { useState } from 'react';

import Link from 'next/link';

import { motion, AnimatePresence, useReducedMotion } from 'motion/react';

import {
  Wallet,
  Eye,
  EyeOff,
  ArrowDownLeft,
  ArrowUpRight,
  ChartNoAxesCombined,
  TrendingUp,
  LockKeyhole,
} from 'lucide-react';

import type { WalletSummaryData } from '@/lib/wallet/types';

/* ========================================
   NETRO AI — WALLET SUMMARY PROPERTIES
======================================== */

interface WalletSummaryProps {
  data: WalletSummaryData;
}

/* ========================================
   ORBITAL WALLET WATERMARK
======================================== */

function WalletWatermark() {
  return (
    <svg
      viewBox='0 0 260 260'
      fill='none'
      aria-hidden='true'
      className='
        pointer-events-none absolute
        -right-12 top-2 size-[230px]
        select-none opacity-30
        sm:right-0 sm:size-[290px]
      '>
      {[45, 65, 85, 105, 125].map((radius, index) => (
        <circle
          key={radius}
          cx='130'
          cy='130'
          r={radius}
          stroke='#818CF8'
          strokeWidth='0.8'
          strokeDasharray={index % 2 === 0 ? '3 6' : '20 12'}
        />
      ))}

      <ellipse
        cx='130'
        cy='130'
        rx='120'
        ry='42'
        transform='rotate(-35 130 130)'
        stroke='#A5B4FC'
        strokeWidth='0.8'
      />

      <ellipse
        cx='130'
        cy='130'
        rx='120'
        ry='42'
        transform='rotate(35 130 130)'
        stroke='#818CF8'
        strokeWidth='0.8'
      />

      <circle
        cx='130'
        cy='130'
        r='36'
        fill='#312E81'
        fillOpacity='0.35'
        stroke='#818CF8'
      />

      <path
        d='M115 150V110L145 150V110'
        stroke='#A5B4FC'
        strokeWidth='4'
        strokeLinecap='round'
        strokeLinejoin='round'
      />

      <circle cx='130' cy='25' r='3' fill='#C7D2FE' />

      <circle cx='235' cy='130' r='2.5' fill='#A5B4FC' />

      <circle cx='45' cy='130' r='2' fill='#818CF8' />
    </svg>
  );
}

/* ========================================
   ANIMATED BALANCE DISPLAY
======================================== */

function BalanceDisplay({
  value,
  visible,
  large = false,
}: {
  value: string;
  visible: boolean;
  large?: boolean;
}) {
  const reducedMotion = useReducedMotion();

  const displayValue = visible ? value : large ? '••••••' : '••••';

  return (
    <div className='overflow-hidden'>
      <AnimatePresence mode='wait' initial={false}>
        <motion.span
          key={visible ? 'visible' : 'hidden'}

          initial={{
            opacity: reducedMotion ? 1 : 0,
            y: reducedMotion ? 0 : 5,
          }}

          animate={{
            opacity: 1,
            y: 0,
          }}

          exit={{
            opacity: reducedMotion ? 1 : 0,
            y: reducedMotion ? 0 : -5,
          }}

          transition={{
            duration: reducedMotion ? 0 : 0.14,
          }}

          aria-label={
            visible
              ? value === '—'
                ? 'Amount unavailable'
                : value
              : 'Amount hidden'
          }

          className={`
            block font-semibold
            tabular-nums
            tracking-[-0.045em]
            text-white

            ${
              large
                ? 'text-[42px] leading-tight sm:text-[54px]'
                : 'text-[24px] leading-tight sm:text-[30px]'
            }
          `}>
          {displayValue}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

/* ========================================
   DIGITAL WALLET SUMMARY
======================================== */

export default function WalletSummary({ data }: WalletSummaryProps) {
  const [balanceVisible, setBalanceVisible] = useState(true);

  const metrics = [
    {
      label: 'Total invested',
      value: data.totalInvested ?? '—',
      icon: ChartNoAxesCombined,
    },
    {
      label: 'Investment returns',
      value: data.investmentReturns ?? '—',
      icon: TrendingUp,
    },
  ];

  return (
    <section aria-labelledby='wallet-summary-heading' className='netro-reveal'>
      {/* SECTION HEADER */}

      <div
        className='
          mb-4 flex items-center
          justify-between gap-3
        '>
        <h2
          id='wallet-summary-heading'
          className='
            text-[23px] font-semibold
            tracking-[-0.04em]
            sm:text-[26px]
          '>
          Financial overview
        </h2>

        <Link
          href='/wallet'
          prefetch={false}
          className='
            inline-flex shrink-0
            items-center gap-1
            text-xs font-medium
            text-primary transition-colors
            hover:text-primary-hover
          '>
          View wallet
          <ArrowUpRight size={14} />
        </Link>
      </div>

      {/* ==================================
          MAIN WALLET CARD
      ================================== */}

      <div
        className='
          netro-wallet-card
          relative isolate overflow-hidden
          rounded-[30px] p-5
          text-white sm:p-8
        '>
        {/* AMBIENT BACKGROUND */}

        <div
          aria-hidden='true'
          className='
            pointer-events-none absolute
            -right-20 -top-32 -z-10
            size-[340px] rounded-full
            bg-indigo-600/25
            blur-[100px]
          '
        />

        <WalletWatermark />

        {/* WALLET HEADER */}

        <div
          className='
            relative flex items-center
            justify-between gap-3
          '>
          <div className='flex items-center gap-3'>
            <div
              className='
                flex size-12 shrink-0
                items-center justify-center
                rounded-[17px]
                border border-white/10
                bg-white/[0.07]
                text-indigo-200
              '>
              <Wallet size={24} strokeWidth={1.6} aria-hidden='true' />
            </div>

            <div>
              <h3 className='text-sm font-medium'>Digital wallet</h3>

              <p
                className='
                  mt-1 text-xs text-gray-400
                '>
                Netro AI account
              </p>
            </div>
          </div>

          {/* BALANCE PRIVACY CONTROL */}

          <button
            type='button'

            onClick={() => setBalanceVisible((previous) => !previous)}

            aria-label={
              balanceVisible
                ? 'Hide financial amounts'
                : 'Show financial amounts'
            }

            aria-pressed={!balanceVisible}

            className='
              flex size-11 shrink-0
              items-center justify-center
              rounded-full
              border border-white/10
              bg-white/5 text-gray-300
              transition-colors
              hover:bg-white/10
              hover:text-white
            '>
            {balanceVisible ? (
              <Eye size={19} strokeWidth={1.7} aria-hidden='true' />
            ) : (
              <EyeOff size={19} strokeWidth={1.7} aria-hidden='true' />
            )}
          </button>
        </div>

        {/* ==================================
            AVAILABLE BALANCE
        ================================== */}

        <div className='relative mt-9'>
          <p className='text-xs text-gray-400'>Available balance</p>

          <div className='mt-2'>
            <BalanceDisplay
              value={data.availableBalance ?? '—'}
              visible={balanceVisible}
              large
            />
          </div>

          <div
            className='
              mt-3 flex items-center
              gap-1.5 text-xs
              text-indigo-200
            '>
            <LockKeyhole size={13} aria-hidden='true' />
            Wallet not yet activated
          </div>
        </div>

        {/* ==================================
            INVESTMENT METRICS
        ================================== */}

        <div
          className='
            relative mt-7 grid
            grid-cols-2 gap-5
            border-t border-white/10
            pt-6
          '>
          {metrics.map((metric) => {
            const Icon = metric.icon;

            return (
              <div key={metric.label} className='min-w-0'>
                <div
                  className='
                    flex items-center
                    gap-1.5 text-xs
                    text-gray-400
                  '>
                  <Icon
                    size={15}
                    className='
                      shrink-0
                      text-indigo-300
                    '
                    aria-hidden='true'
                  />

                  {metric.label}
                </div>

                <div className='mt-3'>
                  <BalanceDisplay
                    value={metric.value}
                    visible={balanceVisible}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* ==================================
            FINANCIAL ACTIONS
        ================================== */}

        <div
          className='
            relative mt-7 grid
            grid-cols-2 gap-3
          '>
          <button
            type='button'
            disabled
            aria-describedby='wallet-availability'
            className='
              flex min-h-12
              cursor-not-allowed
              items-center justify-center
              gap-2 rounded-full
              bg-white/10 px-3
              text-xs font-medium
              text-gray-400 sm:text-sm
            '>
            <ArrowDownLeft size={18} strokeWidth={1.8} aria-hidden='true' />
            Deposit
          </button>

          <button
            type='button'
            disabled
            aria-describedby='wallet-availability'
            className='
              flex min-h-12
              cursor-not-allowed
              items-center justify-center
              gap-2 rounded-full
              border border-white/15
              bg-transparent px-3
              text-xs font-medium
              text-gray-400 sm:text-sm
            '>
            <ArrowUpRight size={18} strokeWidth={1.8} aria-hidden='true' />
            Withdraw
          </button>
        </div>
      </div>

      {/* WALLET AVAILABILITY NOTICE */}

      <p
        id='wallet-availability'
        className='
          mt-4 flex items-center
          justify-center gap-1.5
          text-center text-[11px]
          leading-relaxed text-muted
        '>
        <LockKeyhole size={12} className='shrink-0' aria-hidden='true' />
        Financial services are not enabled yet.
      </p>
    </section>
  );
}
