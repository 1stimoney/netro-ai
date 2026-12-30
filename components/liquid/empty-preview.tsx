'use client';

import { useState } from 'react';

import { ArrowUpRight } from 'lucide-react';

import { LiquidEmpty, type EmptyStateType } from './liquid-empty';

import { LiquidButton } from './liquid-loading';

import { useLiquid } from './liquid-provider';

/* ========================================
   EMPTY STATE PREVIEW CONFIGURATION
======================================== */

const previewTypes: {
  type: EmptyStateType;
  label: string;
  action?: string;
}[] = [
  {
    type: 'wallet',
    label: 'Wallet',
    action: 'Fund wallet',
  },
  {
    type: 'investments',
    label: 'Investments',
    action: 'Explore investments',
  },
  {
    type: 'activity',
    label: 'Activity',
  },
  {
    type: 'notifications',
    label: 'Notifications',
  },
  {
    type: 'search',
    label: 'Search',
    action: 'Clear filters',
  },
  {
    type: 'documents',
    label: 'Documents',
    action: 'Upload document',
  },
  {
    type: 'default',
    label: 'Generic',
  },
];

/* ========================================
   DEVELOPMENT PREVIEW
======================================== */

export default function EmptyPreview() {
  const { notify } = useLiquid();

  const [type, setType] = useState<EmptyStateType>('investments');

  const [compact, setCompact] = useState(false);

  const selected = previewTypes.find((item) => item.type === type);

  function handlePreviewAction() {
    notify({
      type: 'info',
      title: 'Preview action',
      message: 'This is a demonstration. No actual operation was performed.',
    });
  }

  return (
    <div className='mt-8 border-t border-border pt-6'>
      {/* PREVIEW HEADING */}

      <h2 className='text-lg font-semibold tracking-tight'>
        Liquid empty states
      </h2>

      <p className='mt-2 text-xs leading-relaxed text-muted'>
        Explore reusable empty interfaces for different areas of Netro AI.
      </p>

      {/* EMPTY STATE SELECTOR */}

      <div
        className='
          mt-5 flex flex-wrap gap-2
          rounded-[22px] border border-border
          bg-surface p-3
        '>
        {previewTypes.map((item) => (
          <button
            key={item.type}
            type='button'
            aria-pressed={type === item.type}
            onClick={() => setType(item.type)}
            className={`
              rounded-full px-3.5 py-2.5
              text-xs font-medium
              transition-colors duration-300
              ${
                type === item.type
                  ? 'bg-white text-primary shadow-sm'
                  : 'text-muted hover:text-foreground'
              }
            `}>
            {item.label}
          </button>
        ))}
      </div>

      {/* SIZE SELECTOR */}

      <div
        className='
          mt-4 flex items-center
          justify-between gap-3
        '>
        <span className='text-xs text-muted'>Compact layout</span>

        <button
          type='button'
          role='switch'
          aria-label='Compact layout'
          aria-checked={compact}
          onClick={() => setCompact((current) => !current)}
          className={`
            relative inline-flex h-7 w-12
            shrink-0 items-center rounded-full
            transition-colors duration-300
            ${compact ? 'bg-primary' : 'bg-border'}
          `}>
          <span
            aria-hidden='true'
            className={`
              inline-block size-5
              rounded-full bg-white shadow-sm
              motion-safe:transition-transform
              duration-300
              ${compact ? 'translate-x-6' : 'translate-x-1'}
            `}
          />
        </button>
      </div>

      {/* EMPTY STATE DISPLAY */}

      <div
        className='
          mt-5 overflow-hidden
          rounded-[28px] border border-border
          bg-white
        '>
        <LiquidEmpty
          key={`${type}-${compact}`}
          type={type}
          size={compact ? 'compact' : 'default'}
          action={
            selected?.action ? (
              <LiquidButton
                onClick={handlePreviewAction}
                className={compact ? 'text-xs' : ''}>
                {selected.action}

                <ArrowUpRight size={16} />
              </LiquidButton>
            ) : undefined
          }
        />
      </div>
    </div>
  );
}
