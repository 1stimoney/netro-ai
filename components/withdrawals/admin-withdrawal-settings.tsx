'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';

import { Settings2 } from 'lucide-react';

import { api } from '@/convex/_generated/api';
import { formatWalletAmount } from '@/lib/wallet/format';

import { LiquidButton, LiquidSkeleton } from '@/components/liquid/liquid-loading';
import { useLiquid } from '@/components/liquid/liquid-provider';

const cardClass =
  'glass-card min-w-0 rounded-[24px] border border-border bg-white/90 p-5 sm:p-6';

export default function AdminWithdrawalSettings() {
  const { notify } = useLiquid();
  const settings = useQuery(
    api.withdrawals.requests.adminConfiguration,
    {},
  );
  const updateMinimum = useMutation(
    api.withdrawals.requests.updateMinimum,
  );

  const [minimumAmount, setMinimumAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (settings) {
      setMinimumAmount(
        formatWalletAmount(settings.minimumAmountAtomic, settings.decimals),
      );
    }
  }, [settings?.minimumAmountAtomic, settings?.decimals]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving || !settings) return;

    const value = minimumAmount.trim();

    if (!/^\\d{1,8}(?:\\.\\d{1,2})?$/.test(value)) {
      setError('Enter a valid USD amount with up to two decimal places.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const result = await updateMinimum({ minimumAmount: value });

      setMinimumAmount(
        formatWalletAmount(result.minimumAmountAtomic, settings.decimals),
      );

      notify({
        type: 'success',
        title: 'Minimum withdrawal updated',
        message: `New withdrawal requests must be at least $${formatWalletAmount(result.minimumAmountAtomic, settings.decimals)}.`,
      });
    } catch (updateError) {
      const message =
        updateError instanceof ConvexError &&
        typeof updateError.data === 'string'
          ? updateError.data
          : 'The withdrawal limit could not be updated. Refresh and try again.';

      setError(message);
      notify({
        type: 'error',
        title: 'Unable to update withdrawal limit',
        message,
        durationMs: 6500,
      });
    } finally {
      setSaving(false);
    }
  }

  if (settings === undefined) {
    return <LiquidSkeleton className='h-44 rounded-[24px]' />;
  }

  if (settings === null) return null;

  return (
    <section className={cardClass}>
      <div className='flex items-start gap-3'>
        <div className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary'>
          <Settings2 size={19} aria-hidden='true' />
        </div>
        <div className='min-w-0'>
          <h2 className='text-sm font-semibold'>Withdrawal limits</h2>
          <p className='mt-1 text-xs leading-relaxed text-muted'>
            Set the minimum USD amount investors may request. This applies to new requests and is checked by the server.
          </p>
        </div>
      </div>

      <div className='mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'>
        <div className='rounded-2xl bg-surface p-3'>
          <p className='text-[10px] text-muted'>Current minimum</p>
          <p className='mt-1 text-lg font-semibold tabular-nums'>
            ${formatWalletAmount(settings.minimumAmountAtomic, settings.decimals)}
          </p>
        </div>
        <div className='rounded-2xl bg-surface p-3'>
          <p className='text-[10px] text-muted'>Maximum request</p>
          <p className='mt-1 text-lg font-semibold tabular-nums'>
            ${formatWalletAmount(settings.maximumAmountAtomic, settings.decimals)}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className='mt-4 flex flex-col gap-3 sm:flex-row sm:items-end'>
        <label className='min-w-0 flex-1'>
          <span className='mb-2 block text-xs font-medium'>New minimum (USD)</span>
          <div className='flex items-center rounded-xl border border-border bg-white px-3 focus-within:border-primary'>
            <span className='text-sm text-muted'>$</span>
            <input
              type='text'
              inputMode='decimal'
              autoComplete='off'
              maxLength={11}
              value={minimumAmount}
              onChange={(event) => {
                const next = event.target.value;
                if (/^\\d{0,8}(?:\\.\\d{0,2})?$/.test(next)) {
                  setMinimumAmount(next);
                  setError('');
                }
              }}
              placeholder='1.00'
              className='h-11 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none'
            />
          </div>
        </label>
        <LiquidButton
          type='submit'
          loading={saving}
          loadingLabel='Saving limit...'
          disabled={saving || !minimumAmount.trim()}
          className='sm:min-w-40'>
          Save minimum
        </LiquidButton>
      </form>

      {error && (
        <p role='alert' className='mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700'>
          {error}
        </p>
      )}

      <p className='mt-3 text-[10px] leading-relaxed text-muted'>
        Allowed range: $0.01 to ${formatWalletAmount(settings.maximumAmountAtomic, settings.decimals)}. Changes affect new requests only; existing requests keep their original amount.
        {settings.updatedAt !== null && settings.updatedByEmail
          ? ` Last updated by ${settings.updatedByEmail}.`
          : ' The initial minimum is $1.00.'}
      </p>
    </section>
  );
}
