'use client';

import { useId } from 'react';

import {
  Wallet,
  Eye,
  EyeOff,
  ArrowDownLeft,
  ArrowUpRight,
  Clock3,
  LockKeyhole,
} from 'lucide-react';

import type { WalletSummaryData } from '@/lib/wallet/types';

import { formatWalletAmount } from '@/lib/wallet/format';

interface WalletBalanceCardProps {
  data: WalletSummaryData | null;
  visible: boolean;
  onToggleVisibility: () => void;
}

function WalletWatermark() {
  return (
    <svg
      viewBox='0 0 260 260'
      fill='none'
      aria-hidden='true'
      className='pointer-events-none absolute -right-12 top-2 size-[230px] select-none opacity-25 sm:right-0 sm:size-[290px]'>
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

      {[-35, 35].map((angle) => (
        <ellipse
          key={angle}
          cx='130'
          cy='130'
          rx='120'
          ry='42'
          transform={`rotate(${angle} 130 130)`}
          stroke='#A5B4FC'
          strokeWidth='0.8'
        />
      ))}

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
    </svg>
  );
}

function BalanceDisplay({
  value,
  visible,
  large = false,
}: {
  value: string | null;
  visible: boolean;
  large?: boolean;
}) {
  const displayed =
    value === null ? '—' : visible ? value : large ? '••••••' : '••••';

  return (
    <span
      aria-label={
        value === null
          ? 'Amount unavailable'
          : visible
            ? value
            : 'Amount hidden'
      }
      className={`block min-w-0 font-semibold tabular-nums tracking-[-0.045em] text-white [overflow-wrap:anywhere] ${
        large
          ? 'text-[36px] leading-tight sm:text-[48px]'
          : 'text-[23px] leading-tight sm:text-[28px]'
      }`}>
      {displayed}
    </span>
  );
}

function getWalletMessage(data: WalletSummaryData | null) {
  if (!data || data.status === 'unavailable') {
    return 'Wallet service unavailable';
  }

  if (data.status === 'not_provisioned') {
    return 'Wallet not yet prepared';
  }

  if (data.walletStatus === 'frozen') {
    return 'Wallet frozen';
  }

  if (data.walletStatus === 'closed') {
    return 'Wallet closed';
  }

  if (data.asset?.status === 'disabled') {
    return 'Asset disabled';
  }

  return 'Synthetic test units · No monetary value';
}

export default function WalletBalanceCard({
  data,
  visible,
  onToggleVisibility,
}: WalletBalanceCardProps) {
  const noticeId = useId();

  const asset = data?.asset;
  const balances = data?.balances;

  function format(value?: string) {
    return value !== undefined && asset
      ? formatWalletAmount(value, asset.decimals)
      : null;
  }

  const available = format(balances?.availableAtomic);
  const pending = format(balances?.pendingAtomic);
  const reserved = format(balances?.reservedAtomic);

  const metrics = [
    {
      label: 'Pending balance',
      value: pending,
      icon: Clock3,
    },
    {
      label: 'Reserved balance',
      value: reserved,
      icon: LockKeyhole,
    },
  ];

  return (
    <div className='min-w-0'>
      <div className='netro-wallet-card relative isolate overflow-hidden rounded-[30px] p-5 text-white sm:p-8'>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute -right-20 -top-32 -z-10 size-[340px] rounded-full bg-indigo-600/25 blur-[100px]'
        />

        <WalletWatermark />

        <div className='relative flex items-center justify-between gap-3'>
          <div className='flex min-w-0 items-center gap-3'>
            <div className='flex size-12 shrink-0 items-center justify-center rounded-[17px] border border-white/10 bg-white/[0.07] text-indigo-200'>
              <Wallet size={24} strokeWidth={1.6} aria-hidden='true' />
            </div>

            <div>
              <h3 className='text-sm font-medium'>Digital wallet</h3>

              <p className='mt-1 text-xs text-gray-400'>
                Netro AI · Development
              </p>
            </div>
          </div>

          <button
            type='button'
            disabled={!balances}
            onClick={onToggleVisibility}
            aria-label='Hide wallet balances'
            aria-pressed={!visible}
            className='flex size-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:opacity-40'>
            {visible ? (
              <Eye size={19} aria-hidden='true' />
            ) : (
              <EyeOff size={19} aria-hidden='true' />
            )}
          </button>
        </div>

        <div className='relative mt-8'>
          <p className='text-xs text-gray-400'>Available balance</p>

          <div className='mt-2'>
            <BalanceDisplay
              value={
                available !== null && asset
                  ? `${available} ${asset.symbol}`
                  : null
              }
              visible={visible}
              large
            />
          </div>

          <p className='mt-3 text-xs leading-relaxed text-indigo-200'>
            {getWalletMessage(data)}
          </p>

          {balances && (
            <p className='mt-1 text-[11px] text-gray-400'>
              Development accounting records only
            </p>
          )}
        </div>

        <div className='relative mt-7 grid grid-cols-2 gap-4 border-t border-white/10 pt-6'>
          {metrics.map((metric) => {
            const Icon = metric.icon;

            return (
              <div key={metric.label} className='min-w-0'>
                <div className='flex items-center gap-1.5 text-xs text-gray-400'>
                  <Icon
                    size={14}
                    className='shrink-0 text-indigo-300'
                    aria-hidden='true'
                  />

                  {metric.label}
                </div>

                <div className='mt-2'>
                  <BalanceDisplay value={metric.value} visible={visible} />
                </div>
              </div>
            );
          })}
        </div>

        <div className='relative mt-7 grid grid-cols-2 gap-3'>
          {[
            { label: 'Deposit', icon: ArrowDownLeft },
            { label: 'Withdraw', icon: ArrowUpRight },
          ].map((action) => {
            const Icon = action.icon;

            return (
              <button
                key={action.label}
                type='button'
                disabled
                aria-describedby={noticeId}
                className='flex min-h-12 cursor-not-allowed items-center justify-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-medium text-gray-400 sm:text-sm'>
                <Icon size={18} aria-hidden='true' />
                {action.label}
              </button>
            );
          })}
        </div>
      </div>

      <p
        id={noticeId}
        className='mt-4 flex items-center justify-center gap-1.5 text-center text-[11px] leading-relaxed text-muted'>
        <LockKeyhole size={12} className='shrink-0' aria-hidden='true' />
        Financial services are not enabled yet.
      </p>
    </div>
  );
}
