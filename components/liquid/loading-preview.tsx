'use client';

import { useState, useRef, useEffect } from 'react';

import { ArrowUpRight } from 'lucide-react';

import {
  LiquidCore,
  LiquidScreen,
  LiquidSkeleton,
  LiquidButton,
} from './liquid-loading';

import { useLiquid } from './liquid-provider';

/* ========================================
   LOADING SYSTEM DEVELOPMENT PREVIEW
======================================== */

export default function LoadingPreview() {
  const { notify } = useLiquid();

  const [loading, setLoading] = useState(false);

  const [showScreen, setShowScreen] = useState(false);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  /* SIMULATED ASYNCHRONOUS OPERATION */

  function simulateOperation() {
    if (timerRef.current !== null) return;

    setLoading(true);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;

      setLoading(false);

      notify({
        type: 'success',
        title: 'Operation completed',
        message: 'The demonstration task has finished.',
      });
    }, 3000);
  }

  return (
    <div className='mt-8 border-t border-border pt-6'>
      <h2 className='text-lg font-semibold tracking-tight'>
        Liquid loading system
      </h2>

      <p className='mt-2 text-xs leading-relaxed text-muted'>
        Preview our intelligence core, skeletons and processing buttons.
      </p>

      {/* AI CORE PREVIEW */}

      <div
        className='
          mt-6 rounded-[24px]
          border border-border bg-white
          px-4 py-5 text-center
        '>
        <LiquidCore size={150} />

        <p className='mt-2 text-xs text-muted'>Netro Intelligence Core</p>
      </div>

      {/* SKELETON PREVIEW */}

      <div
        role='status'
        className='
          mt-5 space-y-5 rounded-[24px]
          border border-border bg-white p-5
        '>
        <span className='sr-only'>Demonstration content loading</span>

        <div className='flex items-center gap-3'>
          <LiquidSkeleton className='size-11 shrink-0 !rounded-full' />

          <div className='flex-1 space-y-2'>
            <LiquidSkeleton className='h-3.5 w-2/5' />

            <LiquidSkeleton className='h-2.5 w-3/5' />
          </div>
        </div>

        <div
          className='
            space-y-3 rounded-[20px]
            bg-surface p-4
          '>
          <LiquidSkeleton className='h-2.5 w-1/3' />

          <LiquidSkeleton className='h-8 w-3/5' />

          <LiquidSkeleton className='h-20 w-full' />
        </div>

        <div className='grid grid-cols-2 gap-3'>
          {[1, 2].map((item) => (
            <div
              key={item}
              className='
                space-y-3 rounded-[20px]
                bg-surface p-4
              '>
              <LiquidSkeleton className='size-9' />

              <LiquidSkeleton className='h-4 w-3/4' />

              <LiquidSkeleton className='h-2.5 w-1/2' />
            </div>
          ))}
        </div>
      </div>

      {/* LOADING BUTTON PREVIEW */}

      <div className='mt-5 space-y-3'>
        <LiquidButton
          loading={loading}
          loadingLabel='Processing...'
          onClick={simulateOperation}
          className='w-full'>
          Test loading button
          <ArrowUpRight size={16} />
        </LiquidButton>

        <LiquidButton
          variant='secondary'
          onClick={() => setShowScreen((current) => !current)}
          className='w-full'>
          {showScreen ? 'Hide loading screen' : 'Preview loading screen'}
        </LiquidButton>

        <LiquidButton disabled className='w-full'>
          Disabled button
        </LiquidButton>
      </div>

      {/* EMBEDDED LOADING SCREEN */}

      {showScreen && (
        <div
          className='
            mt-5 overflow-hidden
            rounded-[24px] border border-border
          '>
          <LiquidScreen fullScreen={false} />
        </div>
      )}
    </div>
  );
}
