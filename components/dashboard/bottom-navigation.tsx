'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { motion, useReducedMotion } from 'motion/react';

import {
  House,
  ChartNoAxesCombined,
  BriefcaseBusiness,
  Wallet,
  Activity,
  UserRound,
} from 'lucide-react';

/* ========================================
   NETRO AI — NAVIGATION DESTINATIONS
======================================== */

const navigationItems = [
  {
    label: 'Home',
    href: '/dashboard',
    icon: House,
  },
  {
    label: 'Invest',
    href: '/invest',
    icon: ChartNoAxesCombined,
  },
  {
    label: 'Portfolio',
    href: '/portfolio',
    icon: BriefcaseBusiness,
  },
  {
    label: 'Wallet',
    href: '/wallet',
    icon: Wallet,
  },
  {
    label: 'Activity',
    href: '/activity',
    icon: Activity,
  },
  {
    label: 'Profile',
    href: '/profile',
    icon: UserRound,
  },
] as const;

/* ========================================
   FLOATING BOTTOM NAVIGATION
======================================== */

export default function BottomNavigation() {
  const pathname = usePathname();

  const reducedMotion = useReducedMotion();

  return (
    <div className='netro-bottom-nav-position'>
      <nav
        aria-label='Investor navigation'
        className='
          netro-bottom-nav
          pointer-events-auto
          mx-auto grid w-full
          max-w-[540px] grid-cols-6
          gap-1 rounded-[30px] p-2
          sm:gap-2 sm:p-2.5
        '>
        {navigationItems.map((item) => {
          const Icon = item.icon;

          const active =
            pathname === item.href || pathname?.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              aria-current={active ? 'page' : undefined}
              className={`
                group relative flex min-w-0
                flex-col items-center
                justify-center gap-1
                rounded-[22px] px-1 py-1.5
                outline-none transition-colors
                focus-visible:ring-2
                focus-visible:ring-primary

                ${active ? 'text-primary' : 'text-muted hover:text-foreground'}
              `}>
              {/* ANIMATED ICON CONTAINER */}

              <motion.div
                whileTap={reducedMotion ? undefined : { scale: 0.88 }}
                className='
                  relative isolate flex
                  h-9 w-full max-w-[60px]
                  items-center justify-center
                '>
                {/* ACTIVE LIQUID INDICATOR */}

                {active && (
                  <motion.span
                    layoutId='netro-active-nav'
                    initial={false}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : {
                            type: 'spring',
                            stiffness: 420,
                            damping: 34,
                            mass: 0.8,
                          }
                    }
                    className='
                      absolute inset-0 -z-10
                      rounded-full
                      bg-primary-light
                    '
                  />
                )}

                <motion.div
                  initial={false}
                  animate={{
                    y: active && !reducedMotion ? -1 : 0,

                    scale: active && !reducedMotion ? 1.08 : 1,
                  }}
                  transition={{
                    duration: reducedMotion ? 0 : 0.2,
                  }}>
                  <Icon
                    size={22}
                    strokeWidth={active ? 2.2 : 1.65}
                    aria-hidden='true'
                  />
                </motion.div>
              </motion.div>

              {/* NAVIGATION LABEL */}

              <span
                className={`
                  whitespace-nowrap
                  text-[9px]
                  leading-none
                  transition-colors
                  sm:text-[11px]

                  ${active ? 'font-semibold' : 'font-medium'}
                `}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
