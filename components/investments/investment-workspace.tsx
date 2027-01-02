'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';

import {
  ArrowLeft,
  ArrowUpRight,
  Cpu,
  Layers3,
  LockKeyhole,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';

import { formatAtomicAmount, parseAtomic, parseDisplayAmount } from '@/convex/wallet/amounts';
import { formatWalletAmount } from '@/lib/wallet/format';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

const cardClass =
  'glass-card min-w-0 rounded-[24px] border border-border bg-white/90 p-5 sm:p-6';

function frequencyUnit(frequency: 'daily' | 'weekly' | 'monthly') {
  if (frequency === 'daily') return 'day';
  if (frequency === 'weekly') return 'week';
  return 'month';
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(timestamp) + ' UTC';
}

function getErrorMessage(error: unknown) {
  if (error instanceof ConvexError && typeof error.data === 'string') {
    return error.data;
  }

  return error instanceof Error
    ? error.message
    : 'The investment request could not be completed.';
}

export default function InvestmentWorkspace() {
  const { notify } = useLiquid();

  const catalogue = useQuery(api.investments.catalog.publicList, {});
  const portfolio = useQuery(api.investments.positions.current, {});
  const wallet = useQuery(api.wallet.usd.current, {});
  const kyc = useQuery(api.kyc.applications.current, {});

  const createInvestment = useMutation(api.investments.positions.create);

  const [selectedProductId, setSelectedProductId] =
    useState<Id<'investmentProducts'> | null>(null);
  const [amount, setAmount] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);

  useEffect(() => {
    if (!selectedProductId) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setSelectedProductId(null);
        setAmount('');
        setError('');
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedProductId]);

  const selectedProduct =
    catalogue?.products.find((product) => product.id === selectedProductId) ??
    null;

  const availableAtomic =
    wallet?.status === 'ready' ? wallet.balances?.availableAtomic ?? '0' : '0';

  const kycApproved =
    kyc?.status === 'approved' && kyc.snapshotCurrent === true;

  let amountAtomic: string | null = null;

  try {
    if (amount.trim()) {
      amountAtomic = parseDisplayAmount(amount, 2);
    }
  } catch {
    amountAtomic = null;
  }

  const amountValid =
    selectedProduct !== null &&
    amountAtomic !== null &&
    parseAtomic(amountAtomic) >= parseAtomic(selectedProduct.minimumInvestmentAtomic) &&
    parseAtomic(amountAtomic) <= parseAtomic(selectedProduct.maximumInvestmentAtomic) &&
    parseAtomic(amountAtomic) <= parseAtomic(availableAtomic);

  const walletReady =
    wallet?.status === 'ready' &&
    wallet.walletStatus === 'active' &&
    wallet.asset?.status === 'enabled';

  function selectProduct(productId: Id<'investmentProducts'>) {
    const product = catalogue?.products.find((item) => item.id === productId);
    if (!product) return;

    setSelectedProductId(productId);
    setAmount(formatAtomicAmount(product.minimumInvestmentAtomic, 2));
    setError('');
  }

  function closeInvestmentDialog() {
    setSelectedProductId(null);
    setAmount('');
    setError('');
  }

  async function handleInvest() {
    if (
      inFlight.current ||
      pending ||
      !selectedProduct ||
      !amountValid ||
      !walletReady ||
      !kycApproved
    ) {
      return;
    }

    inFlight.current = true;
    setPending(true);
    setError('');

    try {
      const result = await createInvestment({
        requestKey: crypto.randomUUID().replaceAll('-', ''),
        productId: selectedProduct.id,
        amount,
      });

      setSelectedProductId(null);
      setAmount('');

      notify({
        type: 'success',
        title: result.duplicate ? 'Investment already recorded' : 'Investment created',
        message: 'Your USD_TEST principal has been recorded and the return schedule is now active.',
      });
    } catch (investError) {
      const message = getErrorMessage(investError);
      setError(message);
      notify({
        type: 'error',
        title: 'Investment unsuccessful',
        message,
        durationMs: 6500,
      });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (
    catalogue === undefined ||
    portfolio === undefined ||
    wallet === undefined ||
    kyc === undefined
  ) {
    return (
      <section className='mx-auto max-w-[1240px] space-y-5'>
        <LiquidSkeleton className='h-14 w-80 max-w-full' />
        <LiquidSkeleton className='h-44 rounded-[28px]' />
        <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
          {Array.from({ length: 3 }).map((_, index) => (
            <LiquidSkeleton key={index} className='h-64 rounded-[24px]' />
          ))}
        </div>
      </section>
    );
  }

  if (catalogue === null || portfolio === null || wallet === null || kyc === null) {
    return (
      <section className={cardClass}>
        <p className='text-sm font-semibold'>Investment workspace unavailable</p>
        <p className='mt-2 text-xs leading-relaxed text-muted'>Sign in with an active investor account to view investment opportunities.</p>
      </section>
    );
  }

  return (
    <section className='netro-reveal mx-auto w-full max-w-[1240px] space-y-7 pb-12'>
      <header>
        <Link
          href='/dashboard'
          prefetch={false}
          className='inline-flex items-center gap-2 text-xs font-medium text-muted hover:text-primary'>
          <ArrowLeft size={16} aria-hidden='true' />
          Back to dashboard
        </Link>

        <div className='mt-6 flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
          <Layers3 size={28} strokeWidth={1.6} aria-hidden='true' />
        </div>
        <p className='mt-5 text-xs font-medium text-primary'>Netro AI marketplace</p>
        <h1 className='mt-2 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>Investment opportunities.</h1>
        <p className='mt-3 max-w-2xl text-sm leading-relaxed text-muted'>
          Explore administrator-published technology infrastructure themes and track your simulated investment positions.
        </p>

        <Link
          href='/portfolio'
          prefetch={false}
          className='mt-4 inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:border-indigo-200 hover:text-primary'>
          <Layers3 size={15} aria-hidden='true' />
          My investment portfolio
          <ArrowUpRight size={14} aria-hidden='true' />
        </Link>
      </header>

      <section className='rounded-[24px] border border-amber-200 bg-amber-50 p-4'>
        <p className='text-xs font-semibold text-amber-950'>USD_TEST development simulation</p>
        <p className='mt-1 text-[11px] leading-relaxed text-amber-900'>
          No company shares, securities, GPUs or other real-world assets are purchased or held. These are simulated technology themes. Return rates are configured by the platform administrator, are not guaranteed and do not represent a promise of real-world performance.
        </p>
      </section>

      <section className='grid gap-3 sm:grid-cols-3'>
        <article className={cardClass}>
          <p className='text-xs text-muted'>Available to invest</p>
          <p className='mt-2 text-2xl font-semibold tabular-nums'>${formatWalletAmount(availableAtomic, 2)}</p>
          <p className='mt-1 text-[10px] text-muted'>USD_TEST wallet balance</p>
        </article>
        <article className={cardClass}>
          <p className='text-xs text-muted'>Active positions</p>
          <p className='mt-2 text-2xl font-semibold tabular-nums'>{portfolio.positions.filter((position) => position.status === 'active').length}</p>
          <p className='mt-1 text-[10px] text-muted'>Your current investments</p>
        </article>
        <article className={cardClass}>
          <p className='text-xs text-muted'>Return credits</p>
          <p className='mt-2 text-2xl font-semibold tabular-nums'>${formatWalletAmount(portfolio.positions.reduce((sum, position) => sum + BigInt(position.totalReturnsAtomic), BigInt(0)).toString(), 2)}</p>
          <p className='mt-1 text-[10px] text-muted'>Recorded simulated returns</p>
        </article>
      </section>

      {!walletReady && (
        <section className={cardClass}>
          <div className='flex items-start gap-3'>
            <Wallet size={20} className='mt-0.5 text-primary' aria-hidden='true' />
            <div className='min-w-0 flex-1'>
              <h2 className='text-sm font-semibold'>Prepare your USD wallet</h2>
              <p className='mt-1 text-xs leading-relaxed text-muted'>An active USD_TEST wallet is required before you can invest.</p>
              <Link href='/wallet' className='mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary'>Open wallet <ArrowUpRight size={14}/></Link>
            </div>
          </div>
        </section>
      )}

      {!kycApproved && (
        <section className={cardClass}>
          <div className='flex items-start gap-3'>
            <LockKeyhole size={20} className='mt-0.5 text-primary' aria-hidden='true' />
            <div className='min-w-0 flex-1'>
              <h2 className='text-sm font-semibold'>Identity approval required</h2>
              <p className='mt-1 text-xs leading-relaxed text-muted'>Complete identity verification and wait for an administrator to approve the current profile before investing.</p>
              <Link href='/profile/verification' className='mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary'>Open identity verification <ArrowUpRight size={14}/></Link>
            </div>
          </div>
        </section>
      )}

      <section className='space-y-4'>
        <div className='flex flex-wrap items-end justify-between gap-3'>
          <div>
            <h2 className='text-xl font-semibold tracking-tight'>Available opportunities</h2>
            <p className='mt-1 text-xs text-muted'>Only offerings published by an administrator appear here.</p>
          </div>
          <div className='flex items-center gap-3'>
            <Link href='/activity' prefetch={false} className='inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:text-primary-hover'>
              View activity <ArrowUpRight size={13} aria-hidden='true' />
            </Link>
            <span className='text-[10px] text-muted'>{catalogue.products.length} available</span>
          </div>
        </div>

        {catalogue.products.length === 0 ? (
          <div className={cardClass}>
            <Cpu className='size-9 text-muted' aria-hidden='true' />
            <h3 className='mt-3 text-sm font-semibold'>No investments published yet</h3>
            <p className='mt-1 max-w-lg text-xs leading-relaxed text-muted'>The investment catalogue is being prepared. Published opportunities will appear here when the administrator has configured their terms.</p>
          </div>
        ) : (
          <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
            {catalogue.products.map((product) => (
              <article key={product.id} className={`${cardClass} flex flex-col`}>
                <div className='flex items-center justify-between gap-2'>
                  <span className='rounded-full bg-primary-light px-3 py-1.5 text-[10px] font-semibold capitalize text-primary'>{product.category.replaceAll('_', ' ')}</span>
                  <span className='text-[10px] text-muted'>{product.brand}</span>
                </div>
                <h3 className='mt-4 text-base font-semibold leading-snug'>{product.name}</h3>
                <p className='mt-2 flex-1 text-xs leading-relaxed text-muted'>{product.description}</p>

                <div className='mt-5 grid grid-cols-2 gap-2'>
                  <div className='rounded-xl bg-surface p-3'>
                    <p className='text-[10px] text-muted'>Simulated return</p>
                    <p className='mt-1 text-lg font-semibold tabular-nums'>{(product.returnRateBps / 100).toFixed(2)}%</p>
                    <p className='text-[10px] capitalize text-muted'>per {frequencyUnit(product.frequency)}</p>
                  </div>
                  <div className='rounded-xl bg-surface p-3'>
                    <p className='text-[10px] text-muted'>Minimum</p>
                    <p className='mt-1 text-lg font-semibold tabular-nums'>${formatWalletAmount(product.minimumInvestmentAtomic, 2)}</p>
                    <p className='text-[10px] text-muted'>USD_TEST</p>
                  </div>
                  <div className='rounded-xl bg-surface p-3'>
                    <p className='text-[10px] text-muted'>Return duration</p>
                    <p className='mt-1 text-lg font-semibold tabular-nums'>{product.returnPeriods}</p>
                    <p className='text-[10px] capitalize text-muted'>{frequencyUnit(product.frequency)} periods</p>
                  </div>
                </div>

                {product.offeringClosesAt !== null && (
                  <p className='mt-3 text-[10px] text-muted'>Accepting new positions until {formatDate(product.offeringClosesAt)}.</p>
                )}
                <p className='mt-3 text-[10px] leading-relaxed text-muted'>{product.disclosure}</p>

                <button
                  type='button'
                  onClick={() => selectProduct(product.id)}
                  disabled={!walletReady || !kycApproved || (product.offeringClosesAt !== null && product.offeringClosesAt <= Date.now())}
                  className='mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-foreground px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50'>
                  <Sparkles size={15} aria-hidden='true' />
                  {product.offeringClosesAt !== null && product.offeringClosesAt <= Date.now() ? 'Offering closed' : 'Invest in this opportunity'}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {selectedProduct && typeof document !== 'undefined' && createPortal(
        <div
          className='fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm sm:p-6'
          onClick={(event) => {
            if (event.target === event.currentTarget) closeInvestmentDialog();
          }}>
          <section
            role='dialog'
            aria-modal='true'
            aria-labelledby='investment-dialog-title'
            className='netro-reveal my-auto max-h-[min(92dvh,900px)] w-full max-w-xl overflow-y-auto rounded-[28px] border border-white/70 bg-white p-5 shadow-2xl sm:p-7'>
            <div className='flex items-start justify-between gap-4'>
              <div className='min-w-0'>
                <p className='text-[10px] font-semibold uppercase tracking-[0.12em] text-primary'>Investment request</p>
                <h2 id='investment-dialog-title' className='mt-1 text-xl font-semibold tracking-tight'>{selectedProduct.name}</h2>
                <p className='mt-1 text-xs text-muted'>Simulated return: {(selectedProduct.returnRateBps / 100).toFixed(2)}% per {frequencyUnit(selectedProduct.frequency)} for {selectedProduct.returnPeriods} periods</p>
              </div>
              <button
                type='button'
                onClick={closeInvestmentDialog}
                aria-label='Close investment dialog'
                className='flex size-10 shrink-0 items-center justify-center rounded-full border border-border text-muted transition-colors hover:bg-surface hover:text-foreground'>
                <X size={18} aria-hidden='true' />
              </button>
            </div>

            <div className='mt-5 grid grid-cols-2 gap-3'>
              <div className='rounded-2xl bg-surface p-3'>
                <p className='text-[10px] text-muted'>Available balance</p>
                <p className='mt-1 text-base font-semibold tabular-nums'>\${formatWalletAmount(availableAtomic, 2)}</p>
                <p className='text-[10px] text-muted'>USD_TEST</p>
              </div>
              <div className='rounded-2xl bg-surface p-3'>
                <p className='text-[10px] text-muted'>Return schedule</p>
                <p className='mt-1 text-base font-semibold capitalize'>{selectedProduct.frequency}</p>
                <p className='text-[10px] text-muted'>{selectedProduct.returnPeriods} total periods</p>
              </div>
            </div>

            <label className='mt-5 block'>
              <span className='mb-2 block text-xs font-medium'>Investment amount (USD)</span>
              <div className='flex items-center rounded-xl border border-border bg-white px-3 focus-within:border-primary'>
                <span className='text-sm text-muted'>$</span>
                <input
                  type='text'
                  inputMode='decimal'
                  autoComplete='off'
                  autoFocus
                  maxLength={11}
                  value={amount}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (!/^\d{0,8}(?:\.\d{0,2})?$/.test(next)) return;
                    if (next && !next.endsWith('.')) {
                      try {
                        const nextAtomic = parseDisplayAmount(next, 2);
                        if (parseAtomic(nextAtomic) > parseAtomic(availableAtomic)) {
                          setAmount(next);
                          setError('Investment amount cannot exceed your available balance.');
                          return;
                        }
                        if (parseAtomic(nextAtomic) > parseAtomic(selectedProduct.maximumInvestmentAtomic)) {
                          setAmount(next);
                          setError('Investment amount exceeds this product maximum.');
                          return;
                        }
                      } catch {
                        return;
                      }
                    }
                    setAmount(next);
                    setError('');
                  }}
                  className='h-12 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none'
                  placeholder='0.00'
                  aria-describedby='investment-amount-hint'
                />
              </div>
              <p id='investment-amount-hint' className='mt-2 text-[10px] leading-relaxed text-muted'>
                Minimum \${formatWalletAmount(selectedProduct.minimumInvestmentAtomic, 2)} · Maximum \${formatWalletAmount(selectedProduct.maximumInvestmentAtomic, 2)} · Available \${formatWalletAmount(availableAtomic, 2)}
              </p>
            </label>

            {error && <p role='alert' className='mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700'>{error}</p>}

            <div className='mt-5 rounded-2xl border border-border p-4'>
              <p className='text-xs font-semibold'>Before you confirm</p>
              <p className='mt-1 text-[11px] leading-relaxed text-muted'>
                Your principal will be deducted from your available USD_TEST wallet balance. The return rate, frequency and number of return periods are fixed for this position. At maturity, the final return and your original principal are credited to your wallet. This is a development simulation, not a purchase of company shares or real-world assets.
              </p>
            </div>

            <div className='mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center'>
              <button
                type='button'
                onClick={closeInvestmentDialog}
                disabled={pending}
                className='inline-flex min-h-11 items-center justify-center rounded-full border border-border px-5 py-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface disabled:opacity-50'>
                Cancel
              </button>
              <LiquidButton
                onClick={() => void handleInvest()}
                loading={pending}
                loadingLabel='Creating investment...'
                disabled={!amountValid || pending || !walletReady || !kycApproved}
                className='sm:flex-1'>
                Confirm investment
              </LiquidButton>
            </div>
          </section>
        </div>,
        document.body,
      )}
      <section className={cardClass}>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div className='min-w-0'>
            <p className='text-xs font-semibold'>Already invested?</p>
            <p className='mt-1 text-xs leading-relaxed text-muted'>View your positions, credited returns, upcoming return dates and full investment history in one place.</p>
          </div>
          <Link
            href='/portfolio'
            prefetch={false}
            className='inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-hover'>
            Open my portfolio
            <ArrowUpRight size={14} aria-hidden='true' />
          </Link>
        </div>
      </section>
    </section>
  );
}
