'use client';

import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  useId,
  type ReactNode,
} from 'react';

import { usePathname } from 'next/navigation';

import {
  ShieldCheck,
  TriangleAlert,
  CircleAlert,
  ArrowUpRight,
  X,
} from 'lucide-react';

/* ========================================
   CONFIRMATION TYPES
======================================== */

export type ConfirmVariant = 'default' | 'warning' | 'danger';

export interface ConfirmOptions {
  title: string;
  description: string;

  variant?: ConfirmVariant;

  confirmLabel?: string;
  cancelLabel?: string;

  details?: readonly {
    label: string;
    value: string;
  }[];
}

type ConfirmFunction = (options: ConfirmOptions) => Promise<boolean>;

interface PendingConfirmation {
  options: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

const ConfirmContext = createContext<ConfirmFunction | null>(null);

/* ========================================
   VISUAL CONFIGURATION
======================================== */

const variants = {
  default: {
    icon: ShieldCheck,
    iconStyle: 'bg-primary-light text-primary',
    glow: 'bg-indigo-200/40',
    button: 'bg-foreground text-white hover:bg-primary-hover',
  },

  warning: {
    icon: TriangleAlert,
    iconStyle: 'bg-amber-50 text-amber-700',
    glow: 'bg-amber-200/40',
    button: 'bg-foreground text-white hover:bg-primary-hover',
  },

  danger: {
    icon: CircleAlert,
    iconStyle: 'bg-red-50 text-red-600',
    glow: 'bg-red-200/40',
    button: 'bg-red-600 text-white hover:bg-red-700',
  },
};

/* ========================================
   GLOBAL CONFIRMATION PROVIDER
======================================== */

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  const dialogRef = useRef<HTMLDialogElement>(null);

  const cancelRef = useRef<HTMLButtonElement>(null);

  const pendingRef = useRef<PendingConfirmation | null>(null);

  const [options, setOptions] = useState<ConfirmOptions | null>(null);

  const id = useId();

  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  /* ========================================
     RESOLVE CONFIRMATION
  ======================================== */

  const settle = useCallback((confirmed: boolean) => {
    const pending = pendingRef.current;

    if (!pending) return;

    pendingRef.current = null;

    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }

    pending.resolve(confirmed);
  }, []);

  /* ========================================
     REQUEST CONFIRMATION
  ======================================== */

  const confirm = useCallback<ConfirmFunction>((input) => {
    // Prevent overlapping confirmation requests.
    if (pendingRef.current || !dialogRef.current) {
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      const nextOptions = {
        ...input,
        variant: input.variant ?? 'default',
      };

      pendingRef.current = {
        options: nextOptions,
        resolve,
      };

      setOptions(nextOptions);
    });
  }, []);

  /* ========================================
     CANCEL ON NAVIGATION OR UNMOUNT
  ======================================== */

  useEffect(() => {
    return () => {
      settle(false);
    };
  }, [pathname, settle]);

  /* ========================================
     OPEN NATIVE MODAL
  ======================================== */

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || !options || pendingRef.current?.options !== options) {
      return;
    }

    try {
      if (!dialog.open) {
        dialog.showModal();
      }

      // The safer action receives focus first.
      cancelRef.current?.focus({
        preventScroll: true,
      });
    } catch {
      settle(false);
    }
  }, [options, settle]);

  const variant = variants[options?.variant ?? 'default'];

  const Icon = variant.icon;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onCancel={(event) => {
          event.preventDefault();
          settle(false);
        }}
        className='
          netro-confirm text-foreground
        '>
        {options && (
          <div
            className='
            netro-confirm-panel
            relative isolate
            rounded-[30px] border border-white
            bg-white/95 p-6
            backdrop-blur-3xl sm:p-8
  '>
            {/* LIQUID AMBIENT GLOW */}

            <div
              aria-hidden='true'
              className={`
                pointer-events-none absolute
                -left-16 -top-20 -z-10
                size-64 rounded-full
                blur-[70px] ${variant.glow}
              `}
            />

            {/* ICON AND CLOSE BUTTON */}

            <div className='flex items-start justify-between'>
              <div
                className={`
                  netro-confirm-icon
                  flex size-16 items-center
                  justify-center rounded-[22px]
                  border border-white
                  shadow-[0_6px_22px_rgba(17,24,39,0.06)]
                  ${variant.iconStyle}
                `}>
                <Icon size={30} strokeWidth={1.6} aria-hidden='true' />
              </div>

              <button
                type='button'
                aria-label='Cancel confirmation'
                onClick={() => settle(false)}
                className='
                  flex size-10 items-center
                  justify-center rounded-full
                  border border-border/60
                  bg-surface/80 text-muted
                  transition-colors
                  hover:bg-border/50
                  hover:text-foreground
                '>
                <X size={18} strokeWidth={1.8} />
              </button>
            </div>

            {/* DIALOG HEADING */}

            <h2
              id={titleId}
              className='
                mt-6 text-balance text-2xl
                font-semibold leading-tight
                tracking-[-0.045em]
                sm:text-[28px]
              '>
              {options.title}
            </h2>

            {/* DIALOG DESCRIPTION */}

            <p
              id={descriptionId}
              className='
                mt-3 text-sm leading-[1.85]
                text-muted
              '>
              {options.description}
            </p>

            {/* OPTIONAL OPERATION DETAILS */}

            {options.details && options.details.length > 0 && (
              <dl
                className='
                    mt-6 divide-y divide-border/70
                    rounded-[20px]
                    border border-border/60
                    bg-surface/70 px-4
                  '>
                {options.details.map((detail, index) => (
                  <div
                    key={index}
                    className='
                          flex items-start
                          justify-between gap-4
                          py-3.5
                        '>
                    <dt className='shrink-0 text-xs text-muted'>
                      {detail.label}
                    </dt>

                    <dd
                      className='
                            min-w-0 break-all
                            text-right text-xs
                            font-medium tabular-nums
                            text-foreground
                          '>
                      {detail.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            {/* CONFIRMATION ACTIONS */}

            <div
              className='
                mt-7 grid grid-cols-1 gap-3
                border-t border-border/70 pt-5
                sm:grid-cols-2
              '>
              <button
                ref={cancelRef}
                type='button'
                onClick={() => settle(false)}
                className='
                  rounded-full border border-border
                  bg-surface px-5 py-3.5
                  text-sm font-medium text-foreground
                  transition-colors
                  hover:bg-border/60
                '>
                {options.cancelLabel ?? 'Cancel'}
              </button>

              <button
                type='button'
                onClick={() => settle(true)}
                className={`
                  group inline-flex items-center
                  justify-center gap-2
                  rounded-full px-5 py-3.5
                  text-sm font-medium
                  shadow-[0_5px_18px_rgba(17,24,39,0.12)]
                  transition-colors
                  ${variant.button}
                `}>
                {options.confirmLabel ?? 'Confirm'}

                <ArrowUpRight
                  size={16}
                  aria-hidden='true'
                  className='
                    shrink-0 transition-transform
                    motion-safe:group-hover:-translate-y-0.5
                    motion-safe:group-hover:translate-x-0.5
                  '
                />
              </button>
            </div>
          </div>
        )}
      </dialog>
    </ConfirmContext.Provider>
  );
}

/* ========================================
   PUBLIC CONFIRMATION HOOK
======================================== */

export function useConfirm() {
  const context = useContext(ConfirmContext);

  if (!context) {
    throw new Error('useConfirm must be used within ConfirmProvider.');
  }

  return context;
}
