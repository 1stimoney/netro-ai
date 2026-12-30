'use client';

import {
  Check,
  CircleAlert,
  TriangleAlert,
  Info,
  LoaderCircle,
  Trash2,
  Droplets,
} from 'lucide-react';

import { useLiquid } from './liquid-provider';
import { useConfirm } from './liquid-confirm';
import LoadingPreview from './loading-preview';
import EmptyPreview from './empty-preview';

export default function LiquidPreview() {
  const { notify, dismissAll } = useLiquid();

  const confirm = useConfirm();

  async function testConfirmation(variant: 'default' | 'warning' | 'danger') {
    const confirmed = await confirm({
      title:
        variant === 'danger'
          ? 'Delete this document?'
          : variant === 'warning'
            ? 'Review your request'
            : 'Save your changes?',

      description:
        variant === 'danger'
          ? 'This demonstration shows confirmation for an irreversible action.'
          : 'Please review and confirm before continuing.',

      variant,

      confirmLabel: variant === 'danger' ? 'Delete' : 'Continue',

      details:
        variant === 'warning'
          ? [
              {
                label: 'Request',
                value: 'Demo withdrawal',
              },
              {
                label: 'Amount',
                value: '$250.00',
              },
              {
                label: 'Status',
                value: 'Simulation only',
              },
            ]
          : undefined,
    });

    notify({
      type: confirmed ? 'success' : 'info',

      title: confirmed ? 'Action confirmed' : 'Action cancelled',

      message: 'This is a demonstration. No actual changes were made.',
    });
  }

  const actions = [
    {
      label: 'Success',
      icon: Check,
      style: 'bg-emerald-50 text-emerald-600',
      action: () =>
        notify({
          type: 'success',
          title: "You're all set!",
          message: 'Your changes have been saved.',
        }),
    },
    {
      label: 'Error',
      icon: CircleAlert,
      style: 'bg-red-50 text-red-600',
      action: () =>
        notify({
          type: 'error',
          title: 'Something went wrong',
          message: "We couldn't complete your request. Please try again.",
        }),
    },
    {
      label: 'Warning',
      icon: TriangleAlert,
      style: 'bg-amber-50 text-amber-600',
      action: () =>
        notify({
          type: 'warning',
          title: 'Action required',
          message: 'Please review your information before continuing.',
        }),
    },
    {
      label: 'Information',
      icon: Info,
      style: 'bg-primary-light text-primary',
      action: () =>
        notify({
          type: 'info',
          title: 'A little heads-up',
          message: 'There is a new interface update.',
        }),
    },
    {
      label: 'Start loading',
      icon: LoaderCircle,
      style: 'bg-primary-light text-primary',
      action: () =>
        notify({
          id: 'preview-task',
          type: 'loading',
          title: 'One moment',
          message: 'Processing a demonstration task.',
        }),
    },
    {
      label: 'Complete loading',
      icon: Check,
      style: 'bg-emerald-50 text-emerald-600',
      action: () =>
        notify({
          id: 'preview-task',
          type: 'success',
          title: 'Task completed',
          message: 'The demonstration task has finished.',
        }),
    },
  ];

  return (
    <main
      className='
        flex min-h-dvh items-center
        justify-center bg-surface
        px-6 py-16
      '>
      <div
        className='
          glass-card w-full max-w-xl
          p-6 sm:p-10
        '>
        <div
          className='
            mx-auto flex size-16
            items-center justify-center
            rounded-[22px]
            bg-primary-light text-primary
          '>
          <Droplets size={30} strokeWidth={1.6} />
        </div>

        <h1 className='mt-5 text-center text-4xl font-semibold tracking-tighter'>
          Netro<span className='text-primary'> Liquid.</span>
        </h1>

        <p className='mt-3 text-center text-sm leading-relaxed text-muted'>
          Application-wide interface feedback. Development preview only.
        </p>

        <div className='mt-8 grid grid-cols-2 gap-3'>
          {actions.map(({ label, icon: Icon, style, action }) => (
            <button
              key={label}
              type='button'
              onClick={action}
              className={`
                  flex items-center justify-center
                  gap-2 rounded-2xl px-3 py-4
                  text-xs font-semibold
                  transition-transform
                  motion-safe:hover:-translate-y-0.5
                  active:scale-[0.97]
                  ${style}
                `}>
              <Icon size={17} />
              {label}
            </button>
          ))}
        </div>

        <button
          type='button'
          onClick={dismissAll}
          className='
            mt-6 flex w-full items-center
            justify-center gap-2 rounded-full
            border border-border bg-white
            px-4 py-3 text-sm text-muted
            transition-colors
            hover:bg-surface
          '>
          <Trash2 size={16} />
          Clear all notifications
        </button>

        <div className='mt-8 border-t border-border pt-6'>
          <h2 className='text-lg font-semibold tracking-tight'>
            Liquid confirmations
          </h2>

          <p className='mt-2 text-xs leading-relaxed text-muted'>
            Test our custom confirmation dialog variants.
          </p>

          <div className='mt-5 grid grid-cols-1 gap-3'>
            <button
              type='button'
              onClick={() => testConfirmation('default')}
              className='
        rounded-2xl bg-primary-light
        px-4 py-3.5 text-sm
        font-medium text-primary-hover
        transition-colors hover:bg-indigo-100
      '>
              Standard confirmation
            </button>

            <button
              type='button'
              onClick={() => testConfirmation('warning')}
              className='
        rounded-2xl bg-amber-50
        px-4 py-3.5 text-sm
        font-medium text-amber-700
        transition-colors hover:bg-amber-100
      '>
              Warning confirmation
            </button>

            <button
              type='button'
              onClick={() => testConfirmation('danger')}
              className='
        rounded-2xl bg-red-50
        px-4 py-3.5 text-sm
        font-medium text-red-600
        transition-colors hover:bg-red-100
      '>
              Destructive confirmation
            </button>
          </div>
        </div>

        <LoadingPreview />
        <EmptyPreview />
      </div>
    </main>
  );
}
