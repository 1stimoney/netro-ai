'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Menu, X } from 'lucide-react';

const navigation = [
  { label: 'Home', href: '#home' },
  { label: 'About us', href: '#about' },
  { label: 'Investments', href: '#investments' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'FAQ', href: '#faq' },
];

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    const desktop = window.matchMedia('(min-width: 1024px)');

    function handleResize() {
      if (desktop.matches) setIsOpen(false);
    }

    window.addEventListener('keydown', handleEscape);
    desktop.addEventListener('change', handleResize);

    return () => {
      window.removeEventListener('keydown', handleEscape);
      desktop.removeEventListener('change', handleResize);
    };
  }, [isOpen]);

  return (
    <header className='fixed inset-x-0 top-4 z-50 px-4 sm:top-6 sm:px-6'>
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: reduceMotion ? 0 : 0.6,
          ease: [0.22, 1, 0.36, 1],
        }}
        className='relative mx-auto max-w-6xl'>
        {/* MAIN NAVIGATION */}

        <div
          className='
            relative z-20 flex h-17 items-center
            justify-between rounded-full
            border border-white/90 bg-white/80
            px-3 shadow-[0_8px_40px_rgba(17,24,39,0.06)]
            backdrop-blur-2xl
            sm:px-5
          '>
          {/* BRAND */}

          <Link
            href='/'
            aria-label='Netro AI homepage'
            className='group flex shrink-0 items-center gap-2.5'
            onClick={() => setIsOpen(false)}>
            <div
              className='
                relative flex size-10 items-center
                justify-center overflow-hidden
                rounded-[14px] bg-foreground
                shadow-[0_4px_12px_rgba(17,24,39,0.18)]
              '>
              <div
                className='
                  absolute inset-x-0 top-0 h-1/2
                  bg-linear-to-b
                  from-white/20 to-transparent
                '
              />

              <svg
                viewBox='0 0 40 40'
                fill='none'
                aria-hidden='true'
                className='
                  relative size-7
                  transition-transform duration-300
                  motion-safe:group-hover:scale-110
                '>
                <path
                  d='M10 29V11L30 29V11'
                  stroke='white'
                  strokeWidth='3.8'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                />
              </svg>
            </div>

            <span className='text-[23px] font-semibold tracking-[-0.065em]'>
              netro<span className='text-primary'>ai.</span>
            </span>
          </Link>

          {/* DESKTOP LINKS */}

          <nav
            aria-label='Main navigation'
            className='
            hidden items-center gap-1
            rounded-full border border-border/50
            bg-surface/70 p-1 lg:flex
          '>
            {navigation.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className='
        rounded-full px-4 py-2.5
        text-[13px] font-medium text-muted
        transition-all duration-300
        hover:bg-white hover:text-foreground
        hover:shadow-sm
      '>
                {item.label}
              </a>
            ))}
          </nav>

          {/* DESKTOP ACTIONS */}

          <div className='hidden items-center gap-3 lg:flex'>
            <Link
              href='/login'
              prefetch={false}
              className='
                rounded-full px-3 py-2
                text-sm font-medium
                transition-colors hover:text-primary
              '>
              Log in
            </Link>

            <Link
              href='/register'
              prefetch={false}
              className='
                group inline-flex items-center gap-2
                rounded-full bg-foreground
                px-5 py-3 text-sm font-medium text-white
                shadow-[0_4px_14px_rgba(17,24,39,0.12)]
                transition-all duration-300
                hover:bg-primary
                motion-safe:hover:-translate-y-0.5
                active:scale-[0.97]
              '>
              Get started
              <ArrowUpRight
                size={16}
                className='
                  transition-transform duration-300
                  motion-safe:group-hover:translate-x-0.5
                  motion-safe:group-hover:-translate-y-0.5
                '
              />
            </Link>
          </div>

          {/* MOBILE MENU BUTTON */}

          <button
            ref={menuButtonRef}
            type='button'
            aria-label={isOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isOpen}
            aria-controls='mobile-navigation'
            onClick={() => setIsOpen((previous) => !previous)}
            className='
              relative flex size-11 shrink-0
              items-center justify-center
              overflow-hidden rounded-full
              border border-border/60 bg-surface
              transition-colors hover:bg-border/60
              lg:hidden
            '>
            <AnimatePresence initial={false} mode='wait'>
              <motion.span
                key={isOpen ? 'close' : 'menu'}
                initial={{
                  opacity: 0,
                  rotate: reduceMotion ? 0 : -45,
                  scale: reduceMotion ? 1 : 0.7,
                }}
                animate={{
                  opacity: 1,
                  rotate: 0,
                  scale: 1,
                }}
                exit={{
                  opacity: 0,
                  rotate: reduceMotion ? 0 : 45,
                  scale: reduceMotion ? 1 : 0.7,
                }}
                transition={{
                  duration: reduceMotion ? 0 : 0.16,
                }}
                className='absolute flex items-center justify-center'>
                {isOpen ? <X size={21} /> : <Menu size={21} />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>

        {/* MOBILE NAVIGATION PANEL */}

        <div id='mobile-navigation' className='lg:hidden'>
          <AnimatePresence>
            {isOpen && (
              <motion.div
                initial={{
                  opacity: 0,
                  y: reduceMotion ? 0 : -12,
                  scale: reduceMotion ? 1 : 0.97,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                }}
                exit={{
                  opacity: 0,
                  y: reduceMotion ? 0 : -12,
                  scale: reduceMotion ? 1 : 0.97,
                }}
                transition={{
                  duration: reduceMotion ? 0 : 0.28,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ transformOrigin: 'top center' }}
                className='
                  absolute inset-x-0 top-full mt-3
                  max-h-[calc(100dvh-120px)]
                  overflow-y-auto rounded-[28px]
                  border border-white/90 bg-white/95
                  p-4 shadow-[0_20px_60px_rgba(17,24,39,0.10)]
                  backdrop-blur-3xl
                '>
                <nav aria-label='Mobile navigation' className='space-y-1'>
                  {navigation.map((item, index) => (
                    <motion.div
                      key={item.label}
                      initial={{
                        opacity: 0,
                        x: reduceMotion ? 0 : -8,
                      }}
                      animate={{
                        opacity: 1,
                        x: 0,
                      }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.2,
                        delay: reduceMotion ? 0 : index * 0.045,
                      }}>
                      <a
                        href={item.href}
                        onClick={() => setIsOpen(false)}
                        className='
          group flex items-center gap-4
          rounded-2xl px-4 py-4
          transition-colors hover:bg-surface
        '>
                        <span className='flex-1 text-base font-medium tracking-tight'>
                          {item.label}
                        </span>

                        <ArrowUpRight
                          size={17}
                          className='
            text-muted transition-colors
            group-hover:text-primary
          '
                        />
                      </a>
                    </motion.div>
                  ))}
                </nav>

                <div className='mt-3 space-y-4 border-t border-border pt-4'>
                  <Link
                    href='/register'
                    prefetch={false}
                    onClick={() => setIsOpen(false)}
                    className='
                      flex w-full items-center
                      justify-center gap-2 rounded-full
                      bg-foreground px-5 py-4
                      text-sm font-medium text-white
                      transition-colors hover:bg-primary
                    '>
                    Get started
                    <ArrowUpRight size={17} />
                  </Link>

                  <p className='pb-2 text-center text-sm text-muted'>
                    Already have an account?{' '}
                    <Link
                      href='/login'
                      prefetch={false}
                      onClick={() => setIsOpen(false)}
                      className='font-semibold text-foreground hover:text-primary'>
                      Log in
                    </Link>
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </header>
  );
}
