'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';

import {
  Activity,
  Cpu,
  Database,
  Layers3,
  History,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';

import { formatWalletAmount } from '@/lib/wallet/format';
import { formatAtomicAmount } from '@/convex/wallet/amounts';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

type Category = 'gpu_compute' | 'ai_infrastructure' | 'semiconductors';
type Frequency = 'daily' | 'weekly' | 'monthly';
type ProductStatus = 'draft' | 'active' | 'paused' | 'closed' | 'archived';

type ProductFormValues = {
  name: string;
  brand: string;
  category: Category;
  description: string;
  disclosure: string;
  minimumInvestment: string;
  maximumInvestment: string;
  returnRatePercent: string;
  frequency: Frequency;
  returnPeriods: string;
  offeringClosesOn: string;
  status: ProductStatus;
};

const defaultDisclosure =
  'Development simulation only. This thematic sandbox product is not direct shares, ownership, endorsement or an affiliation with the named company. Returns are administrator-configured for testing, are not guaranteed and are not backed by a real asset purchase.';

const cardClass =
  'glass-card min-w-0 rounded-[24px] border border-border bg-white/90 p-5 sm:p-6';

const categoryOptions: { value: Category; label: string }[] = [
  { value: 'gpu_compute', label: 'GPU compute' },
  { value: 'ai_infrastructure', label: 'AI infrastructure' },
  { value: 'semiconductors', label: 'Semiconductors' },
];

const frequencyOptions: { value: Frequency; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const statusOptions: { value: ProductStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active — available to investors' },
  { value: 'paused', label: 'Paused — new investments blocked' },
  { value: 'closed', label: 'Closed — no new investments' },
  { value: 'archived', label: 'Archived' },
];

function getErrorMessage(error: unknown) {
  if (error instanceof ConvexError && typeof error.data === 'string') {
    return error.data;
  }

  return error instanceof Error
    ? error.message
    : 'The investment product could not be saved.';
}

function dateInputValue(timestamp?: number) {
  return timestamp === undefined ? '' : new Date(timestamp).toISOString().slice(0, 10);
}

function utcEndOfDay(value: string): number | undefined {
  if (!value) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error('Enter a valid UTC closing date.');
  const [, year, month, day] = match;
  const endOfDay = Date.UTC(Number(year), Number(month) - 1, Number(day) + 1) - 1;
  if (new Date(endOfDay).toISOString().slice(0, 10) !== value) {
    throw new Error('Enter a valid UTC closing date.');
  }
  return endOfDay;
}

function getInitialValues(product?: Doc<'investmentProducts'>): ProductFormValues {
  if (!product) {
    return {
      name: '',
      brand: '',
      category: 'ai_infrastructure',
      description: '',
      disclosure: defaultDisclosure,
      minimumInvestment: '10.00',
      maximumInvestment: '10000.00',
      returnRatePercent: '',
      frequency: 'monthly',
      returnPeriods: '12',
      offeringClosesOn: '',
      status: 'draft',
    };
  }

  return {
    name: product.name,
    brand: product.brand,
    category: product.category,
    description: product.description,
    disclosure: product.disclosure,
    minimumInvestment: formatAtomicAmount(product.minimumInvestmentAtomic, 2),
    maximumInvestment: formatAtomicAmount(product.maximumInvestmentAtomic, 2),
    returnRatePercent:
      product.returnRateBps > 0
        ? (product.returnRateBps / 100).toFixed(2)
        : '',
    frequency: product.frequency,
    returnPeriods: String(product.returnPeriods ?? 12),
    offeringClosesOn: dateInputValue(product.offeringClosesAt),
    status: product.status,
  };
}

function InvestmentProductForm({
  product,
  onSaved,
}: {
  product?: Doc<'investmentProducts'>;
  onSaved: () => void;
}) {
  const { notify } = useLiquid();
  const createProduct = useMutation(api.investments.catalog.create);
  const updateProduct = useMutation(api.investments.catalog.update);

  const [values, setValues] = useState<ProductFormValues>(() => getInitialValues(product));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setValues(getInitialValues(product));
    setError('');
  }, [
    product?._id,
    product?.updatedAt,
    product?.returnRateBps,
    product?.frequency,
    product?.returnPeriods,
    product?.offeringClosesAt,
    product?.status,
  ]);

  function change<K extends keyof ProductFormValues>(
    key: K,
    value: ProductFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setError('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError('');

    try {
      const { returnPeriods, offeringClosesOn, ...productValues } = values;
      const payload = {
        ...productValues,
        returnPeriods: Number(returnPeriods),
        offeringClosesAt: utcEndOfDay(offeringClosesOn) ?? null,
      };

      if (product) {
        await updateProduct({
          productId: product._id,
          ...payload,
        });
      } else {
        await createProduct(payload);
        setValues(getInitialValues());
      }

      notify({
        type: 'success',
        title: product ? 'Investment updated' : 'Investment created',
        message: values.status === 'active'
          ? 'The offering is available to eligible investors. New positions use these terms.'
          : 'The investment settings have been saved.',
      });
      onSaved();
    } catch (saveError) {
      const message = getErrorMessage(saveError);
      setError(message);
      notify({
        type: 'error',
        title: 'Unable to save investment',
        message,
        durationMs: 6500,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-4'>
      <div className='grid gap-3 sm:grid-cols-2'>
        <label className='min-w-0'>
          <span className='mb-1.5 block text-xs font-medium'>Investment name</span>
          <input
            required
            minLength={4}
            maxLength={100}
            value={values.name}
            onChange={(event) => change('name', event.target.value)}
            placeholder='AI compute infrastructure'
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'
          />
        </label>
        <label className='min-w-0'>
          <span className='mb-1.5 block text-xs font-medium'>Brand / theme</span>
          <input
            required
            maxLength={80}
            value={values.brand}
            onChange={(event) => change('brand', event.target.value)}
            placeholder='NVIDIA'
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'
          />
        </label>
        <label>
          <span className='mb-1.5 block text-xs font-medium'>Category</span>
          <select
            value={values.category}
            onChange={(event) => change('category', event.target.value as Category)}
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'>
            {categoryOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className='mb-1.5 block text-xs font-medium'>Availability</span>
          <select
            value={values.status}
            onChange={(event) => change('status', event.target.value as ProductStatus)}
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'>
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      <label className='block'>
        <span className='mb-1.5 block text-xs font-medium'>Description</span>
        <textarea
          required
          minLength={20}
          maxLength={1200}
          rows={3}
          value={values.description}
          onChange={(event) => change('description', event.target.value)}
          className='w-full resize-y rounded-xl border border-border bg-white px-3 py-3 text-xs leading-relaxed outline-none focus:border-primary'
        />
      </label>

      <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
        <label>
          <span className='mb-1.5 block text-xs font-medium'>Minimum (USD)</span>
          <input
            required
            inputMode='decimal'
            value={values.minimumInvestment}
            onChange={(event) => change('minimumInvestment', event.target.value)}
            placeholder='10.00'
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'
          />
        </label>
        <label>
          <span className='mb-1.5 block text-xs font-medium'>Maximum (USD)</span>
          <input
            required
            inputMode='decimal'
            value={values.maximumInvestment}
            onChange={(event) => change('maximumInvestment', event.target.value)}
            placeholder='10000.00'
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'
          />
        </label>
        <label>
          <span className='mb-1.5 block text-xs font-medium'>Return rate (%)</span>
          <input
            required={values.status === 'active'}
            inputMode='decimal'
            value={values.returnRatePercent}
            onChange={(event) => change('returnRatePercent', event.target.value)}
            placeholder='Set before activation'
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'
          />
        </label>
        <label>
          <span className='mb-1.5 block text-xs font-medium'>Return frequency</span>
          <select
            value={values.frequency}
            onChange={(event) => change('frequency', event.target.value as Frequency)}
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'>
            {frequencyOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className='grid gap-3 sm:grid-cols-2'>
        <label>
          <span className='mb-1.5 block text-xs font-medium'>Return duration (periods)</span>
          <input
            required
            type='number'
            min={1}
            max={365}
            step={1}
            value={values.returnPeriods}
            onChange={(event) => change('returnPeriods', event.target.value)}
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'
          />
          <span className='mt-1 block text-[10px] leading-relaxed text-muted'>Number of scheduled return credits. For example, 12 monthly periods means 12 months.</span>
        </label>
        <label>
          <span className='mb-1.5 block text-xs font-medium'>Last investment date (UTC)</span>
          <input
            type='date'
            value={values.offeringClosesOn}
            onChange={(event) => change('offeringClosesOn', event.target.value)}
            className='h-11 w-full rounded-xl border border-border bg-white px-3 text-xs outline-none focus:border-primary'
          />
          <span className='mt-1 block text-[10px] leading-relaxed text-muted'>The offering stops accepting new positions at the end of this date. Leave blank for no scheduled close.</span>
        </label>
      </div>

      <label className='block'>
        <span className='mb-1.5 block text-xs font-medium'>Risk and product disclosure</span>
        <textarea
          required
          minLength={40}
          maxLength={2000}
          rows={3}
          value={values.disclosure}
          onChange={(event) => change('disclosure', event.target.value)}
          className='w-full resize-y rounded-xl border border-border bg-white px-3 py-3 text-xs leading-relaxed outline-none focus:border-primary'
        />
      </label>

      <div className='rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900'>
        The rate is a simulated gross return per selected period, not an annual rate or guaranteed yield. Existing positions keep the rate, frequency and return duration accepted when they were opened.
      </div>

      {error && (
        <p role='alert' className='rounded-xl bg-red-50 p-3 text-xs text-red-700'>{error}</p>
      )}

      <div className='flex justify-end'>
        <LiquidButton
          type='submit'
          loading={saving}
          loadingLabel='Saving investment...'
          disabled={saving}>
          {product ? 'Save investment settings' : 'Create investment'}
        </LiquidButton>
      </div>
    </form>
  );
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(timestamp) + ' UTC';
}

export default function AdminInvestmentsWorkspace() {
  const { notify } = useLiquid();
  const catalogue = useQuery(api.investments.catalog.adminList, {});
  const overview = useQuery(api.investments.positions.adminOverview, {});
  const seedSample = useMutation(api.investments.seed.seedSample);

  const [seeding, setSeeding] = useState(false);

  async function handleSeed() {
    if (seeding) return;
    setSeeding(true);

    try {
      const result = await seedSample({});
      notify({
        type: 'success',
        title: 'Sample catalogue ready',
        message: `${result.created} added, ${result.skipped} already existed. Set rates and activate products before investors can see them.`,
      });
    } catch (error) {
      notify({
        type: 'error',
        title: 'Unable to seed catalogue',
        message: getErrorMessage(error),
      });
    } finally {
      setSeeding(false);
    }
  }

  if (catalogue === undefined || overview === undefined) {
    return (
      <section className='mx-auto max-w-[1240px] space-y-5'>
        <LiquidSkeleton className='h-16 w-80 max-w-full' />
        <LiquidSkeleton className='h-48 rounded-[28px]' />
        <LiquidSkeleton className='h-80 rounded-[28px]' />
      </section>
    );
  }

  if (catalogue === null || overview === null) {
    return (
      <section className={cardClass}>
        <p className='text-sm font-semibold'>Administrator access required</p>
        <p className='mt-2 text-xs text-muted'>Investment products and investor positions are available only to authorized administrators.</p>
      </section>
    );
  }

  return (
    <section className='netro-reveal mx-auto w-full max-w-[1240px] space-y-6 pb-12'>
      <header className='flex flex-wrap items-end justify-between gap-4'>
        <div>
          <div className='flex size-14 items-center justify-center rounded-[20px] bg-primary-light text-primary'>
            <Layers3 size={28} strokeWidth={1.6} aria-hidden='true' />
          </div>
          <p className='mt-5 text-xs font-medium text-primary'>Admin operations</p>
          <h1 className='mt-2 text-[34px] font-semibold leading-tight tracking-[-0.055em] sm:text-[44px]'>Investment management.</h1>
          <p className='mt-3 max-w-2xl text-sm leading-relaxed text-muted'>Create investment themes, configure simulated return terms and monitor investor positions.</p>
        </div>
        <LiquidButton
          onClick={() => void handleSeed()}
          loading={seeding}
          loadingLabel='Seeding catalogue...'
          variant='secondary'>
          <Database size={16} />
          Seed sample investments
        </LiquidButton>
      </header>

      <section className='rounded-[24px] border border-amber-200 bg-amber-50 p-4'>
        <p className='text-xs font-semibold text-amber-950'>Development investment simulator</p>
        <p className='mt-1 text-[11px] leading-relaxed text-amber-900'>
          Positions and periodic returns use USD_TEST only. No securities, company shares, GPUs or other real-world assets are purchased or held by this workflow. Named companies are technology themes, not claims of partnership or ownership. At maturity, the final scheduled return and 100% of the original principal are credited to the investor wallet. Do not activate an offering for real customers without verified underlying rights, disclosures, legal review and funded return obligations.
        </p>
      </section>

      <div className='grid gap-3 sm:grid-cols-3'>
        <article className={cardClass}>
          <p className='text-xs text-muted'>Positions shown</p>
          <p className='mt-2 text-2xl font-semibold tabular-nums'>{overview.summary.positionsShown}</p>
          <p className='mt-1 text-[10px] text-muted'>Most recent 100 records</p>
        </article>
        <article className={cardClass}>
          <p className='text-xs text-muted'>Principal represented</p>
          <p className='mt-2 text-2xl font-semibold tabular-nums'>${formatWalletAmount(overview.summary.totalPrincipalAtomic, 2)}</p>
          <p className='mt-1 text-[10px] text-muted'>USD_TEST sandbox ledger</p>
        </article>
        <article className={cardClass}>
          <p className='text-xs text-muted'>Return credits shown</p>
          <p className='mt-2 text-2xl font-semibold tabular-nums'>${formatWalletAmount(overview.summary.totalReturnsAtomic, 2)}</p>
          <p className='mt-1 text-[10px] text-muted'>Most recent 100 return events</p>
        </article>
      </div>

      <section className={cardClass}>
        <div className='mb-4 flex items-center gap-2'>
          <Plus size={18} className='text-primary' aria-hidden='true' />
          <div>
            <h2 className='text-sm font-semibold'>Add an investment product</h2>
            <p className='mt-1 text-[11px] text-muted'>New products start as drafts. Set a rate and activate them when ready.</p>
          </div>
        </div>
        <InvestmentProductForm onSaved={() => undefined} />
      </section>

      <section className='space-y-3'>
        <div className='flex items-end justify-between gap-3'>
          <div>
            <h2 className='text-lg font-semibold tracking-tight'>Investment catalogue</h2>
            <p className='mt-1 text-xs text-muted'>{catalogue.products.length} products · Draft and paused items are visible only to admins.</p>
          </div>
          <span className='text-[10px] text-muted'>Updated {formatDate(catalogue.checkedAt)}</span>
        </div>
        {catalogue.products.length === 0 ? (
          <div className={cardClass}>
            <Cpu className='size-8 text-muted' aria-hidden='true' />
            <p className='mt-3 text-sm font-semibold'>No investment products yet</p>
            <p className='mt-1 text-xs text-muted'>Seed the sample catalogue or create the first investment product above.</p>
          </div>
        ) : (
          <div className='space-y-4'>
            {catalogue.products.map((product) => (
              <article key={product._id} className={cardClass}>
                <div className='mb-4 flex flex-wrap items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <p className='text-[10px] font-semibold uppercase tracking-[0.12em] text-primary'>{product.brand} · {product.category.replaceAll('_', ' ')}</p>
                    <h3 className='mt-1 text-base font-semibold'>{product.name}</h3>
                    <p className='mt-1 text-xs leading-relaxed text-muted'>{product.description}</p>
                    <p className='mt-2 text-[10px] text-muted'>
                      {product.returnPeriods ?? 12} {product.frequency} return periods · {product.offeringClosesAt === undefined ? 'No scheduled offering close' : `Accepting positions until ${formatDate(product.offeringClosesAt)}`}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${product.status === 'active' && product.offeringClosesAt !== undefined && product.offeringClosesAt <= Date.now() ? 'bg-surface text-muted' : product.status === 'active' ? 'bg-emerald-50 text-emerald-700' : product.status === 'paused' ? 'bg-amber-50 text-amber-800' : 'bg-surface text-muted'}`}>
                    {product.status === 'active' && product.offeringClosesAt !== undefined && product.offeringClosesAt <= Date.now() ? 'closed' : product.status}
                  </span>
                </div>
                <InvestmentProductForm key={product._id} product={product} onSaved={() => undefined} />
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={cardClass}>
        <div className='flex items-center gap-2'>
          <Activity size={18} className='text-primary' aria-hidden='true' />
          <h2 className='text-sm font-semibold'>Recent investor positions</h2>
        </div>
        {overview.positions.length === 0 ? (
          <p className='mt-3 text-xs text-muted'>Investor investments will appear here after the first purchase.</p>
        ) : (
          <div className='mt-4 overflow-x-auto'>
            <table className='w-full min-w-[980px] text-left text-xs'>
              <thead className='text-[10px] text-muted'>
                <tr>
                  <th className='pb-3 pr-3 font-medium'>Investor</th>
                  <th className='pb-3 pr-3 font-medium'>Investment</th>
                  <th className='pb-3 pr-3 font-medium'>Principal</th>
                  <th className='pb-3 pr-3 font-medium'>Return terms</th>
                  <th className='pb-3 pr-3 font-medium'>Maturity</th>
                  <th className='pb-3 pr-3 font-medium'>Principal repaid</th>
                  <th className='pb-3 pr-3 font-medium'>Accrued</th>
                  <th className='pb-3 font-medium'>Status</th>
                </tr>
              </thead>
              <tbody>
                {overview.positions.slice(0, 20).map((position) => (
                  <tr key={position.id} className='border-t border-border'>
                    <td className='py-3 pr-3'>{position.investorEmail}</td>
                    <td className='py-3 pr-3'>{position.productName}</td>
                    <td className='py-3 pr-3 tabular-nums'>${formatWalletAmount(position.principalAtomic, 2)}</td>
                    <td className='py-3 pr-3'>{(position.returnRateBps / 100).toFixed(2)}% / {position.frequency} · {position.returnPeriods} periods</td>
                    <td className='py-3 pr-3'>{formatDate(position.maturityAt)}</td>
                    <td className='py-3 pr-3'>{position.principalReturnedAt === null ? 'Pending' : formatDate(position.principalReturnedAt)}</td>
                    <td className='py-3 pr-3 tabular-nums'>${formatWalletAmount(position.totalReturnsAtomic, 2)}</td>
                    <td className='py-3 capitalize'>{position.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className='mt-4 flex items-center gap-2 text-[10px] text-muted'>
          <RefreshCw size={12} aria-hidden='true' />
          Return scheduler runs every 15 minutes and processes due periods independently.
          <ShieldCheck size={12} aria-hidden='true' />
          Duplicate period credits are blocked by unique period references and ledger idempotency keys.
        </div>
      </section>

      <section className={cardClass}>
        <div className='flex items-center gap-2'>
          <History size={18} className='text-primary' aria-hidden='true' />
          <h2 className='text-sm font-semibold'>Recent return credits</h2>
        </div>
        {overview.recentReturns.length === 0 ? (
          <p className='mt-3 text-xs text-muted'>Scheduled investor return credits will appear here after the first due period.</p>
        ) : (
          <div className='mt-4 overflow-x-auto'>
            <table className='w-full min-w-[640px] text-left text-xs'>
              <thead className='text-[10px] text-muted'>
                <tr>
                  <th className='pb-3 pr-3 font-medium'>Investor</th>
                  <th className='pb-3 pr-3 font-medium'>Investment</th>
                  <th className='pb-3 pr-3 font-medium'>Return credited</th>
                  <th className='pb-3 font-medium'>Period ended</th>
                </tr>
              </thead>
              <tbody>
                {overview.recentReturns.slice(0, 20).map((record) => (
                  <tr key={record.id} className='border-t border-border'>
                    <td className='py-3 pr-3'>{record.investorEmail}</td>
                    <td className='py-3 pr-3'>{record.productName}</td>
                    <td className='py-3 pr-3 font-semibold tabular-nums text-emerald-700'>+${formatWalletAmount(record.amountAtomic, 2)}</td>
                    <td className='py-3'>{formatDate(record.periodEndAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
