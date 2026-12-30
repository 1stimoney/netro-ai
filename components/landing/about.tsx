'use client';

import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

import {
  ArrowDownRight,
  BrainCircuit,
  Cpu,
  Wallet,
  Orbit,
  Sparkles,
} from 'lucide-react';

/* ========================================
   SCROLL REVEAL COMPONENT
======================================== */

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

function Reveal({ children, className = '', delay = 0 }: RevealProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 35 }}
      whileInView={{
        opacity: 1,
        y: 0,
      }}
      viewport={{
        once: true,
        amount: 0.15,
      }}
      transition={{
        duration: reduceMotion ? 0 : 0.85,
        delay: reduceMotion ? 0 : delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}>
      {children}
    </motion.div>
  );
}

/* ========================================
   HOLOGRAPHIC NEURAL GRAPHIC
======================================== */

function NeuralGraphic() {
  const reduceMotion = useReducedMotion();

  const nodes = Array.from({ length: 12 }, (_, index) => {
    const angle = (index / 12) * Math.PI * 2;

    return {
      x: 200 + Math.cos(angle) * 145,
      y: 110 + Math.sin(angle) * 85,
    };
  });

  return (
    <div className='relative mt-6 flex flex-1 items-center justify-center'>
      <div
        className='
          pointer-events-none absolute
          inset-[20%] rounded-full
          bg-indigo-200/40 blur-[60px]
        '
      />

      <svg
        viewBox='0 0 400 220'
        fill='none'
        aria-hidden='true'
        className='relative w-full max-w-[420px]'>
        <defs>
          <linearGradient id='netro-about-line'>
            <stop offset='0%' stopColor='#6366f1' stopOpacity='0.65' />

            <stop offset='100%' stopColor='#a5b4fc' stopOpacity='0.15' />
          </linearGradient>
        </defs>

        {/* ORBITAL STRUCTURES */}

        {[45, 75, 105].map((radius, index) => (
          <ellipse
            key={radius}
            cx='200'
            cy='110'
            rx={radius * 1.4}
            ry={radius * 0.85}
            stroke='#818cf8'
            strokeWidth={0.8}
            strokeDasharray={index % 2 === 0 ? '4 7' : '1 0'}
            opacity={0.45}
          />
        ))}

        {/* ANIMATED CONNECTIONS */}

        {nodes.map((node, index) => (
          <motion.line
            key={index}
            x1='200'
            y1='110'
            x2={node.x}
            y2={node.y}
            stroke='url(#netro-about-line)'
            strokeWidth='1'
            initial={reduceMotion ? false : { pathLength: 0, opacity: 0 }}
            whileInView={{
              pathLength: 1,
              opacity: 1,
            }}
            viewport={{ once: true }}
            transition={{
              duration: reduceMotion ? 0 : 1.2,
              delay: reduceMotion ? 0 : index * 0.06,
            }}
          />
        ))}

        {/* NEURAL NODES */}

        {nodes.map((node, index) => (
          <motion.g
            key={index}
            initial={reduceMotion ? false : { opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{
              duration: reduceMotion ? 0 : 0.4,
              delay: reduceMotion ? 0 : 0.3 + index * 0.06,
            }}>
            <circle
              cx={node.x}
              cy={node.y}
              r='8'
              fill='#6366f1'
              opacity='0.08'
            />

            <circle cx={node.x} cy={node.y} r='3' fill='#6366f1' />
          </motion.g>
        ))}

        {/* CENTRAL AI PROCESSOR */}

        <rect
          x='158'
          y='68'
          width='84'
          height='84'
          rx='24'
          fill='#ffffff'
          stroke='#c7d2fe'
        />

        <rect
          x='168'
          y='78'
          width='64'
          height='64'
          rx='18'
          fill='#eef2ff'
          stroke='#a5b4fc'
          strokeWidth='0.8'
        />

        <rect x='178' y='88' width='44' height='44' rx='12' fill='#6366f1' />

        <text
          x='200'
          y='116'
          textAnchor='middle'
          fill='white'
          fontSize='18'
          fontWeight='600'
          fontFamily='monospace'>
          AI
        </text>
      </svg>
    </div>
  );
}

/* ========================================
   BENTO CARD COMPONENT
======================================== */

interface BentoCardProps {
  children: ReactNode;
  className?: string;
}

function BentoCard({ children, className = '' }: BentoCardProps) {
  return (
    <article
      className={`
        group relative flex h-full flex-col
        overflow-hidden rounded-[28px]
        border border-border/70 bg-white
        p-6 sm:rounded-[32px] sm:p-8
        shadow-[0_4px_24px_rgba(17,24,39,0.025)]
        transition-[box-shadow,border-color,transform]
        duration-500
        hover:border-primary/25
        hover:shadow-[0_20px_50px_rgba(99,102,241,0.07)]
        motion-safe:hover:-translate-y-1
        ${className}
      `}>
      {children}
    </article>
  );
}

const smallCards = [
  {
    number: '02',
    category: 'Technology',
    icon: Cpu,
    title: 'Built around innovation.',
    description:
      'Our investment focus explores the AI infrastructure, software and emerging technologies shaping the digital economy.',
  },
  {
    number: '03',
    category: 'Accessibility',
    icon: Wallet,
    title: 'Digitally connected.',
    description:
      'Our platform is designed to bring account management, digital asset funding and investment tracking into one intuitive experience.',
  },
];

/* ========================================
   ABOUT NETRO AI
======================================== */

export default function About() {
  return (
    <section
      id='about'
      aria-labelledby='about-heading'
      className='
        relative scroll-mt-28 overflow-hidden
        bg-surface px-6 py-24
        sm:px-8 sm:py-32
        lg:px-12 lg:py-36
      '>
      <div className='mx-auto max-w-6xl'>
        {/* SECTION INTRODUCTION */}

        <div className='mx-auto max-w-3xl text-center'>
          <Reveal>
            <div
              className='
                inline-flex items-center gap-2
                rounded-full border border-border
                bg-white/80 px-4 py-2
                backdrop-blur-xl
              '>
              <Sparkles size={14} className='text-primary' />

              <span
                className='
                  text-[10px] font-medium uppercase
                  tracking-[0.18em] text-primary
                '>
                Discover Netro AI
              </span>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <h2
              id='about-heading'
              className='
                mt-7 text-balance
                text-[clamp(2.5rem,5vw,4.5rem)]
                font-semibold leading-[1.08]
                tracking-[-0.06em]
              '>
              Investing beyond
              <span
                className='
                  block bg-linear-to-r
                  from-indigo-600 to-blue-400
                  bg-clip-text pb-2 text-transparent
                '>
                the present.
              </span>
            </h2>
          </Reveal>

          <Reveal delay={0.2}>
            <p
              className='
                mx-auto mt-5 max-w-xl
                text-base leading-[1.85]
                text-muted sm:text-lg
              '>
              Netro AI is an investment company focused on artificial
              intelligence and the technologies influencing the future of our
              world.
            </p>
          </Reveal>
        </div>

        {/* BENTO GRID */}

        <div
          className='
            mt-14 grid grid-cols-1 gap-4
            sm:mt-20 sm:gap-5
            lg:grid-cols-12
          '>
          {/* MAIN FEATURE CARD */}

          <Reveal className='lg:col-span-7 lg:row-span-2'>
            <BentoCard className='min-h-[380px]'>
              <div className='flex items-center gap-3.5'>
                <div
                  className='
                  flex size-13 shrink-0 items-center
                  justify-center rounded-2xl
                  bg-primary-light text-primary
                '>
                  <BrainCircuit size={25} strokeWidth={1.6} />
                </div>

                <span className='text-base font-semibold tracking-tight text-foreground sm:text-lg'>
                  Our Focus
                </span>
              </div>

              <h3
                className='
                  mt-7 max-w-md text-balance
                  text-3xl font-semibold
                  leading-tight tracking-[-0.045em]
                  sm:text-4xl
                '>
                Intelligence is the next frontier.
              </h3>

              <p className='mt-4 max-w-md text-sm leading-[1.85] text-muted sm:text-base'>
                We focus on the evolving artificial intelligence ecosystem,
                exploring opportunities at the intersection of technology and
                investment.
              </p>

              <NeuralGraphic />

              <div className='mt-4 flex items-center justify-between'>
                <span className='font-mono text-[9px] uppercase tracking-[0.18em] text-muted'>
                  Netro intelligence
                </span>

                <ArrowDownRight size={18} className='text-primary/60' />
              </div>
            </BentoCard>
          </Reveal>

          {/* SECONDARY CARDS */}

          {smallCards.map(
            ({ number, category, icon: Icon, title, description }, index) => (
              <Reveal
                key={number}
                delay={0.1 + index * 0.1}
                className='lg:col-span-5'>
                <BentoCard className='min-h-[240px]'>
                  <div className='flex items-center gap-3.5'>
                    <div
                      className='
                      flex size-12 shrink-0 items-center
                      justify-center rounded-2xl
                      bg-primary-light text-primary
                      transition-transform duration-500
                      motion-safe:group-hover:rotate-[-8deg]
                      '>
                      <Icon size={23} strokeWidth={1.6} />
                    </div>

                    <span className='text-base font-semibold tracking-tight text-foreground sm:text-lg'>
                      {category}
                    </span>
                  </div>

                  <h3
                    className='
                      mt-6 text-2xl font-semibold
                      tracking-[-0.045em]
                      sm:text-[28px]
                    '>
                    {title}
                  </h3>

                  <p className='mt-3 text-sm leading-[1.85] text-muted'>
                    {description}
                  </p>
                </BentoCard>
              </Reveal>
            ),
          )}

          {/* FULL WIDTH VISION CARD */}

          <Reveal className='lg:col-span-12' delay={0.1}>
            <BentoCard className='min-h-[250px] bg-linear-to-br from-white to-indigo-50/80'>
              <div className='relative z-10 max-w-xl'>
                <div className='flex items-center gap-3.5'>
                  <div
                    className='
      flex size-12 shrink-0 items-center
      justify-center rounded-2xl
      border border-indigo-100
      bg-white text-primary
    '>
                    <Orbit size={24} strokeWidth={1.6} />
                  </div>

                  <span className='text-base font-semibold tracking-tight text-foreground sm:text-lg'>
                    Our Vision
                  </span>
                </div>

                <h3
                  className='
                    mt-6 text-3xl font-semibold
                    tracking-[-0.05em] sm:text-4xl
                  '>
                  A long-term perspective.
                </h3>

                <p className='mt-4 text-sm leading-[1.85] text-muted sm:text-base'>
                  Looking beyond today's technology towards tomorrow's
                  possibilities, with a focus on understanding opportunities and
                  their associated investment risks.
                </p>
              </div>

              {/* DECORATIVE HOLOGRAPHIC ORBITS */}

              <div
                aria-hidden='true'
                className='
                  pointer-events-none absolute
                  -bottom-32 -right-24
                  size-[400px] opacity-25
                  sm:size-[500px] lg:opacity-70
                '>
                {[40, 55, 70, 85, 100].map((size) => (
                  <div
                    key={size}
                    className='
                        absolute left-1/2 top-1/2
                        -translate-x-1/2
                        -translate-y-1/2
                        rounded-full border
                        border-indigo-300/50
                      '
                    style={{
                      width: `${size}%`,
                      height: `${size}%`,
                    }}
                  />
                ))}

                <div
                  className='
                    absolute inset-[30%]
                    rounded-full bg-primary/15
                    blur-[40px]
                  '
                />
              </div>
            </BentoCard>
          </Reveal>
        </div>

        {/* SECTION FOOTNOTE */}

        <Reveal delay={0.1}>
          <p className='mx-auto mt-10 max-w-xl text-center text-xs leading-relaxed text-muted'>
            Artificial intelligence presents both opportunities and risks.
            Investment performance is not guaranteed.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
