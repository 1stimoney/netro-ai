'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

import {
  Check,
  CircleAlert,
  TriangleAlert,
  Info,
  LoaderCircle,
  X,
} from 'lucide-react';

/* ========================================
   NETRO LIQUID — TYPES
======================================== */

export type LiquidType = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface LiquidInput {
  id?: string;
  type: LiquidType;
  title: string;
  message?: string;
  durationMs?: number | null;
}

interface LiquidNotification extends LiquidInput {
  id: string;
  revision: number;
}

interface LiquidContextValue {
  notify: (input: LiquidInput) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

interface Announcement {
  revision: number;
  text: string;
  urgent: boolean;
}

const LiquidContext = createContext<LiquidContextValue | null>(null);

/* ========================================
   NOTIFICATION CONFIGURATION
======================================== */

const variants = {
  success: {
    icon: Check,
    iconStyle: 'bg-emerald-50 text-emerald-600',
    glow: 'bg-emerald-200/40',
    line: 'from-emerald-400/80 to-emerald-200/20',
    duration: 5000,
  },

  error: {
    icon: CircleAlert,
    iconStyle: 'bg-red-50 text-red-600',
    glow: 'bg-red-200/40',
    line: 'from-red-400/80 to-red-200/20',
    duration: null,
  },

  warning: {
    icon: TriangleAlert,
    iconStyle: 'bg-amber-50 text-amber-600',
    glow: 'bg-amber-200/40',
    line: 'from-amber-400/80 to-amber-200/20',
    duration: null,
  },

  info: {
    icon: Info,
    iconStyle: 'bg-primary-light text-primary',
    glow: 'bg-indigo-200/40',
    line: 'from-indigo-400/80 to-indigo-200/20',
    duration: 6500,
  },

  loading: {
    icon: LoaderCircle,
    iconStyle: 'bg-primary-light text-primary',
    glow: 'bg-indigo-200/40',
    line: 'from-indigo-400/80 to-indigo-200/20',
    duration: null,
  },
};

/* ========================================
   INDIVIDUAL LIQUID NOTIFICATION
======================================== */

function LiquidToast({
  notification,
  onDismiss,
}: {
  notification: LiquidNotification;
  onDismiss: (id: string) => void;
}) {
  const reduceMotion = useReducedMotion();

  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const variant = variants[notification.type];
  const Icon = variant.icon;

  const duration =
    notification.durationMs === undefined
      ? variant.duration
      : notification.durationMs;

  const isPaused = hovered || focused;

  /* Automatic dismissal */

  useEffect(() => {
    if (duration === null || isPaused) return;

    const timeout = window.setTimeout(() => {
      onDismiss(notification.id);
    }, duration);

    return () => window.clearTimeout(timeout);
  }, [duration, isPaused, notification.id, notification.revision, onDismiss]);

  return (
    <motion.div
      layout={!reduceMotion}
      initial={
        reduceMotion
          ? false
          : {
              opacity: 0,
              y: 24,
              scale: 0.92,
              filter: 'blur(6px)',
            }
      }
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        filter: 'blur(0px)',
      }}
      exit={{
        opacity: 0,
        y: reduceMotion ? 0 : 12,
        scale: reduceMotion ? 1 : 0.95,
      }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : {
              type: 'spring',
              stiffness: 350,
              damping: 30,
              mass: 0.85,
            }
      }
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false);
        }
      }}
      className='
        pointer-events-auto relative isolate
        w-full overflow-hidden rounded-[24px]
        border border-white/90 bg-white/90
        p-4 backdrop-blur-2xl
        shadow-[0_12px_40px_rgba(17,24,39,0.10)]
      '>
      {/* LIQUID AMBIENT GLOW */}

      <div
        aria-hidden='true'
        className={`
          pointer-events-none absolute
          -left-8 -top-12 -z-10
          size-36 rounded-full
          blur-[45px] ${variant.glow}
        `}
      />

      {/* NOTIFICATION CONTENT */}

      <div className='flex items-start gap-3'>
        {/* STATE ICON */}

        <motion.div
          key={notification.type}
          initial={reduceMotion ? false : { scale: 0.7, opacity: 0 }}
          animate={{
            scale: 1,
            opacity: 1,
          }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : {
                  type: 'spring',
                  stiffness: 280,
                  damping: 18,
                }
          }
          className={`
            flex size-11 shrink-0
            items-center justify-center
            rounded-[16px]
            border border-white
            shadow-sm ${variant.iconStyle}
          `}>
          <Icon
            size={22}
            strokeWidth={1.9}
            aria-hidden='true'
            className={
              notification.type === 'loading' ? 'motion-safe:animate-spin' : ''
            }
          />
        </motion.div>

        {/* TITLE AND MESSAGE */}

        <div className='min-w-0 flex-1 py-0.5'>
          <p
            className='
              break-words text-sm
              font-semibold tracking-tight
              text-foreground
            '>
            {notification.title}
          </p>

          {notification.message && (
            <p
              className='
                mt-1 break-words text-xs
                leading-relaxed text-muted
              '>
              {notification.message}
            </p>
          )}
        </div>

        {/* DISMISS BUTTON */}

        <button
          type='button'
          aria-label={`Dismiss ${notification.title}`}
          onClick={() => onDismiss(notification.id)}
          className='
            flex size-9 shrink-0
            items-center justify-center
            rounded-full text-muted
            transition-colors
            hover:bg-surface
            hover:text-foreground
          '>
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>

      {/* DECORATIVE LIQUID ACCENT */}

      <div
        aria-hidden='true'
        className={`
          absolute inset-x-4 bottom-0
          h-[2px] rounded-full
          bg-linear-to-r ${variant.line}
        `}
      />
    </motion.div>
  );
}

/* ========================================
   GLOBAL LIQUID PROVIDER
======================================== */

export function LiquidProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<LiquidNotification[]>([]);

  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  const sequence = useRef(0);

  /* Create or update a notification */

  const notify = useCallback((input: LiquidInput) => {
    const revision = ++sequence.current;

    const id = input.id ?? `netro-liquid-${revision}`;

    const notification: LiquidNotification = {
      ...input,
      id,
      revision,
    };

    setNotifications((current) => {
      const exists = current.some((item) => item.id === id);

      if (exists) {
        return current.map((item) => (item.id === id ? notification : item));
      }

      return [...current, notification];
    });

    setAnnouncement({
      revision,
      text: [input.type, input.title, input.message].filter(Boolean).join('. '),
      urgent: input.type === 'error',
    });

    return id;
  }, []);

  /* Dismiss one notification */

  const dismiss = useCallback((id: string) => {
    setNotifications((current) => current.filter((item) => item.id !== id));
  }, []);

  /* Dismiss all notifications */

  const dismissAll = useCallback(() => {
    setNotifications([]);
  }, []);

  const contextValue = useMemo(
    () => ({
      notify,
      dismiss,
      dismissAll,
    }),
    [notify, dismiss, dismissAll],
  );

  return (
    <LiquidContext.Provider value={contextValue}>
      {children}

      {/* ACCESSIBLE SCREEN READER ANNOUNCEMENTS */}

      <div
        role='status'
        aria-live='polite'
        aria-atomic='true'
        className='sr-only'>
        {announcement && !announcement.urgent && (
          <span key={announcement.revision}>{announcement.text}</span>
        )}
      </div>

      <div role='alert' aria-atomic='true' className='sr-only'>
        {announcement?.urgent && (
          <span key={announcement.revision}>{announcement.text}</span>
        )}
      </div>

      {/* GLOBAL NOTIFICATION VIEWPORT */}

      <div
        role='region'
        aria-label='Notifications'
        className='
    pointer-events-none fixed
    inset-x-3 z-[100]
    top-[calc(env(safe-area-inset-top,0px)+12px)]
    mx-auto flex max-h-[65dvh]
    max-w-[420px] flex-col gap-3
    overflow-y-auto p-2 no-scrollbar

    sm:top-auto sm:left-auto sm:right-5
    sm:bottom-[calc(env(safe-area-inset-bottom,0px)+var(--netro-toast-bottom,16px))]
    sm:mx-0 sm:w-[420px]
  '>
        <AnimatePresence initial={false}>
          {notifications.map((notification) => (
            <LiquidToast
              key={notification.id}
              notification={notification}
              onDismiss={dismiss}
            />
          ))}
        </AnimatePresence>
      </div>
    </LiquidContext.Provider>
  );
}

/* ========================================
   PUBLIC NOTIFICATION HOOK
======================================== */

export function useLiquid() {
  const context = useContext(LiquidContext);

  if (!context) {
    throw new Error('useLiquid must be used within LiquidProvider.');
  }

  return context;
}
