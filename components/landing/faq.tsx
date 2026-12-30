'use client';

import { useId, useState } from 'react';
import Link from 'next/link';

import { motion, useReducedMotion } from 'motion/react';

import {
  MessagesSquare,
  Plus,
  Headset,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';

/* ========================================
   FREQUENTLY ASKED QUESTIONS
======================================== */

const faqs = [
  {
    question: 'What is Netro AI?',
    answer:
      'Netro AI is an investment company focused on artificial intelligence and emerging technologies. Our platform is designed to provide a connected experience for exploring investment opportunities, managing digital assets and tracking investments.',
  },
  {
    question: 'How do I create an account?',
    answer:
      'Our planned registration process uses your email address and a one-time verification code. After verifying your email, you can complete your profile and proceed with identity verification.',
  },
  {
    question: 'Is identity verification required?',
    answer:
      'Yes. Before accessing financial services, users must complete identity verification by submitting a valid government-issued identification document and a selfie. Additional information may be requested where necessary.',
  },
  {
    question: 'How do I fund my Netro wallet?',
    answer:
      'Wallet funding will be supported through cryptocurrency deposits. You will be able to select a supported asset and blockchain network. Deposits will be credited following successful verification and the required blockchain confirmations.',
  },
  {
    question: 'How do investment plans work?',
    answer:
      'Each published investment plan will specify its investment requirements, duration, applicable return terms and associated risks. You should review these details before committing any funds.',
  },
  {
    question: 'Are investment returns guaranteed?',
    answer:
      'No. Investing involves risk, including possible loss of capital. Actual returns depend on the applicable investment terms and underlying investment performance. Projected returns should not be interpreted as guaranteed profits.',
  },
  {
    question: 'How do I withdraw my funds?',
    answer:
      'Withdrawals will be processed through supported cryptocurrency networks. Eligible available balances may be withdrawn subject to identity verification, applicable investment terms, network fees and security checks.',
  },
  {
    question: 'Can I access Netro AI on my phone?',
    answer:
      'Netro AI is being designed as a responsive, mobile-first platform. You will be able to access your account, wallet, investment information and notifications through a compatible mobile browser.',
  },
];

/* ========================================
   LIQUID GLASS ACCORDION ITEM
======================================== */

interface FAQItemProps {
  question: string;
  answer: string;
  isOpen: boolean;
  onToggle: () => void;
  index: number;
}

function FAQItem({ question, answer, isOpen, onToggle, index }: FAQItemProps) {
  const id = useId();
  const reduceMotion = useReducedMotion();

  const buttonId = `${id}-button`;
  const panelId = `${id}-panel`;

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 20 }}
      whileInView={{
        opacity: 1,
        y: 0,
      }}
      viewport={{
        once: true,
        amount: 0.1,
      }}
      transition={{
        duration: reduceMotion ? 0 : 0.65,
        delay: reduceMotion ? 0 : Math.min(index * 0.05, 0.2),
        ease: [0.22, 1, 0.36, 1],
      }}>
      <article
        className={`
          relative isolate overflow-hidden
          rounded-[24px] border
          transition-[background-color,border-color,box-shadow]
          duration-500 sm:rounded-[28px]
          ${
            isOpen
              ? `
                border-indigo-200/80 bg-white
                shadow-[0_8px_35px_rgba(99,102,241,0.07)]
              `
              : `
                border-border/80 bg-white/70
                hover:border-indigo-200
                hover:bg-white
              `
          }
          backdrop-blur-xl
        `}>
        {/* LIQUID AMBIENT GLOW */}

        <div
          aria-hidden='true'
          className={`
            pointer-events-none absolute
            -right-12 -top-16 -z-10
            size-40 rounded-full
            bg-indigo-200/25 blur-[45px]
            transition-opacity duration-500
            ${isOpen ? 'opacity-100' : 'opacity-0'}
          `}
        />

        {/* QUESTION HEADER */}

        <h3>
          <button
            id={buttonId}
            type='button'
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={onToggle}
            className='
              group flex w-full items-center
              justify-between gap-5
              px-5 py-5 text-left
              sm:px-7 sm:py-6
              focus-visible:outline-offset-[-4px]
            '>
            <span
              className='
                text-sm font-semibold
                leading-relaxed tracking-tight
                sm:text-base
              '>
              {question}
            </span>

            {/* ANIMATED PLUS ICON */}

            <span
              className={`
                relative flex size-10 shrink-0
                items-center justify-center
                rounded-full border
                transition-[background-color,color,border-color,box-shadow]
                duration-300
                ${
                  isOpen
                    ? `
                      border-primary bg-primary
                      text-white
                      shadow-[0_4px_16px_rgba(99,102,241,0.25)]
                    `
                    : `
                      border-border/60 bg-surface
                      text-muted
                      group-hover:text-primary
                    `
                }
              `}>
              <motion.span
                animate={{
                  rotate: isOpen ? 180 : 0,
                }}
                transition={{
                  duration: reduceMotion ? 0 : 0.4,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className='relative flex size-5 items-center justify-center'>
                <Plus size={19} strokeWidth={1.8} aria-hidden='true' />

                <motion.span
                  aria-hidden='true'
                  animate={{
                    scaleY: isOpen ? 0 : 1,
                    opacity: isOpen ? 0 : 1,
                  }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.2,
                  }}
                  className='absolute inset-0 bg-inherit'
                />

                {/* Horizontal minus overlay */}

                <span
                  aria-hidden='true'
                  className={`
                    absolute inset-0 flex
                    items-center justify-center
                    rounded-sm bg-primary
                    transition-opacity duration-200
                    ${isOpen ? 'opacity-100' : 'opacity-0'}
                  `}>
                  <span className='h-[1.8px] w-3.5 rounded-full bg-white' />
                </span>
              </motion.span>
            </span>
          </button>
        </h3>

        {/* SMOOTH HEIGHT EXPANSION */}

        <motion.div
          id={panelId}
          role='region'
          aria-labelledby={buttonId}
          aria-hidden={!isOpen}
          initial={false}
          animate={{
            height: isOpen ? 'auto' : 0,
            opacity: isOpen ? 1 : 0,
          }}
          transition={{
            height: {
              duration: reduceMotion ? 0 : 0.45,
              ease: [0.22, 1, 0.36, 1],
            },
            opacity: {
              duration: reduceMotion ? 0 : 0.25,
              delay: isOpen && !reduceMotion ? 0.08 : 0,
            },
          }}
          className='overflow-hidden'>
          <div className='px-5 pb-6 sm:px-7 sm:pb-7'>
            <div className='border-t border-indigo-100/70 pt-4'>
              <p
                className='
                  max-w-2xl text-sm
                  leading-[1.9] text-muted
                  sm:text-[15px]
                '>
                {answer}
              </p>
            </div>
          </div>
        </motion.div>
      </article>
    </motion.div>
  );
}

/* ========================================
   MAIN FAQ SECTION
======================================== */

export default function FAQ() {
  const [activeIndex, setActiveIndex] = useState<number | null>(0);

  const reduceMotion = useReducedMotion();

  const transition = {
    duration: reduceMotion ? 0 : 0.85,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  function toggleQuestion(index: number) {
    setActiveIndex((current) => (current === index ? null : index));
  }

  return (
    <section
      id='faq'
      aria-labelledby='faq-heading'
      className='
        relative isolate overflow-hidden
        bg-background px-6 py-24
        sm:px-8 sm:py-32
        lg:px-12 lg:py-36
      '>
      {/* AMBIENT BACKGROUND */}

      <div
        aria-hidden='true'
        className='
          pointer-events-none absolute
          -left-48 top-1/3 -z-10
          size-[600px] rounded-full
          bg-indigo-100/40 blur-[150px]
        '
      />

      <div
        className='
          mx-auto grid max-w-6xl
          items-start gap-12
          lg:grid-cols-[0.85fr_1.15fr]
          lg:gap-20
        '>
        {/* LEFT — SECTION INTRODUCTION */}

        <div className='text-center lg:text-left'>
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{
              opacity: 1,
              y: 0,
            }}
            viewport={{ once: true }}
            transition={transition}>
            <div
              className='
                inline-flex items-center gap-2
                rounded-full border border-border
                bg-white/80 px-4 py-2
                backdrop-blur-xl
              '>
              <MessagesSquare size={14} className='text-primary' />

              <span
                className='
                  text-[10px] font-medium
                  uppercase tracking-[0.18em]
                  text-primary
                '>
                Here to help
              </span>
            </div>
          </motion.div>

          {/* ANIMATED HEADLINE */}

          <motion.h2
            id='faq-heading'
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    y: 30,
                    filter: 'blur(6px)',
                  }
            }
            whileInView={{
              opacity: 1,
              y: 0,
              filter: 'blur(0px)',
            }}
            viewport={{ once: true }}
            transition={{
              ...transition,
              delay: reduceMotion ? 0 : 0.1,
            }}
            className='
              mt-7 text-balance
              text-[clamp(2.5rem,4.5vw,4rem)]
              font-semibold leading-[1.08]
              tracking-[-0.06em]
            '>
            Questions?
            <span
              className='
                block bg-linear-to-r
                from-indigo-600 to-blue-400
                bg-clip-text pb-2 text-transparent
              '>
              We&apos;ve got answers.
            </span>
          </motion.h2>

          <motion.p
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{
              opacity: 1,
              y: 0,
            }}
            viewport={{ once: true }}
            transition={{
              ...transition,
              delay: reduceMotion ? 0 : 0.2,
            }}
            className='
              mx-auto mt-5 max-w-md
              text-base leading-[1.85]
              text-muted sm:text-lg lg:mx-0
            '>
            Everything you need to know about getting started and navigating
            your Netro AI investment experience.
          </motion.p>

          {/* DESKTOP SUPPORT CARD */}

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{
              opacity: 1,
              y: 0,
            }}
            viewport={{ once: true }}
            transition={{
              ...transition,
              delay: reduceMotion ? 0 : 0.3,
            }}
            className='mt-10 hidden lg:block'>
            <SupportCard />
          </motion.div>
        </div>

        {/* RIGHT — ACCORDION */}

        <div className='min-w-0 space-y-3 sm:space-y-4'>
          {faqs.map((faq, index) => (
            <FAQItem
              key={faq.question}
              question={faq.question}
              answer={faq.answer}
              index={index}
              isOpen={activeIndex === index}
              onToggle={() => toggleQuestion(index)}
            />
          ))}

          <div
            className='
              flex items-start justify-center
              gap-2 px-3 pt-5
            '>
            <ShieldCheck size={16} className='mt-0.5 shrink-0 text-primary' />

            <p className='text-xs leading-relaxed text-muted'>
              Review all applicable investment terms and risk disclosures before
              participating.
            </p>
          </div>
        </div>

        {/* MOBILE SUPPORT CARD */}

        <div className='lg:hidden'>
          <SupportCard />
        </div>
      </div>
    </section>
  );
}

/* ========================================
   SUPPORT CARD
======================================== */

function SupportCard() {
  return (
    <div
      className='
        relative isolate overflow-hidden
        rounded-[28px] border border-indigo-100
        bg-linear-to-br from-white to-indigo-50/80
        p-6 text-left
        shadow-[0_6px_30px_rgba(99,102,241,0.04)]
      '>
      <div
        aria-hidden='true'
        className='
          pointer-events-none absolute
          -right-14 -top-14 -z-10
          size-44 rounded-full
          bg-indigo-200/40 blur-[55px]
        '
      />

      <div className='flex items-center gap-3.5'>
        <div
          className='
            flex size-12 shrink-0 items-center
            justify-center rounded-2xl
            border border-indigo-100 bg-white
            text-primary
            shadow-[0_4px_16px_rgba(99,102,241,0.08)]
          '>
          <Headset size={24} strokeWidth={1.6} />
        </div>

        <h3 className='text-lg font-semibold tracking-tight'>
          Still have questions?
        </h3>
      </div>

      <p className='mt-4 text-sm leading-relaxed text-muted'>
        Need more information about Netro AI? Connect with our support team.
      </p>

      <Link
        href='/contact'
        prefetch={false}
        className='
          group mt-5 inline-flex items-center
          gap-2 rounded-full border border-indigo-100
          bg-white px-5 py-3
          text-xs font-semibold text-primary-hover
          transition-colors duration-300
          hover:bg-primary hover:text-white
        '>
        Contact support
        <ArrowUpRight
          size={15}
          className='
            transition-transform
            motion-safe:group-hover:-translate-y-0.5
            motion-safe:group-hover:translate-x-0.5
          '
        />
      </Link>
    </div>
  );
}
