'use client';

import { useRef, useState, type FormEvent } from 'react';

import { useRouter } from 'next/navigation';

import { useQuery, useMutation } from 'convex/react';

import type { FunctionReturnType } from 'convex/server';

import {
  ArrowLeft,
  UserRoundPen,
  Fingerprint,
  MapPin,
  ShieldCheck,
  LockKeyhole,
  MailCheck,
  ChevronDown,
  Check,
  Info,
  RotateCcw,
} from 'lucide-react';

import { api } from '@/convex/_generated/api';

import {
  LiquidButton,
  LiquidSkeleton,
} from '@/components/liquid/liquid-loading';

import { useLiquid } from '@/components/liquid/liquid-provider';

import { useConfirm } from '@/components/liquid/liquid-confirm';

/* ========================================
   NETRO AI — PERSONAL INFORMATION TYPES
======================================== */

type InvestorInformation = NonNullable<
  FunctionReturnType<typeof api.profile.personal.get>
>;

type PersonalDetails = NonNullable<InvestorInformation['details']>;

type Gender = PersonalDetails['gender'];

type FormValues = PersonalDetails & {
  firstName: string;
  lastName: string;
};

const inputClassName = `
  min-h-14 w-full min-w-0
  rounded-[16px] border border-border
  bg-surface/70 px-4 py-3
  text-base text-foreground
  outline-none transition-all
  placeholder:text-gray-400
  focus:border-primary focus:bg-white
  focus:ring-4 focus:ring-indigo-100
  disabled:opacity-60
  motion-reduce:transition-none
`;

/* ========================================
   GENDER OPTIONS
======================================== */

const genderOptions = [
  { value: 'male', label: 'Male' },

  { value: 'female', label: 'Female' },

  {
    value: 'non_binary',
    label: 'Non-binary',
  },

  {
    value: 'another_identity',
    label: 'Another identity',
  },

  {
    value: 'prefer_not_to_say',
    label: 'Prefer not to say',
  },
] as const;

/* ========================================
   INITIAL FORM VALUES
======================================== */

function getFormValues(investor: InvestorInformation): FormValues {
  return {
    firstName: investor.firstName ?? '',
    lastName: investor.lastName ?? '',

    dateOfBirth: investor.details?.dateOfBirth ?? '',

    gender: investor.details?.gender ?? null,

    country: investor.details?.country ?? '',

    addressLine1: investor.details?.addressLine1 ?? '',

    addressLine2: investor.details?.addressLine2 ?? '',

    city: investor.details?.city ?? '',

    region: investor.details?.region ?? '',

    postalCode: investor.details?.postalCode ?? '',
  };
}

/* ========================================
   REUSABLE TEXT FIELD
======================================== */

interface TextFieldProps {
  id: string;
  label: string;
  value: string;

  onChange: (value: string) => void;

  placeholder?: string;
  autoComplete?: string;

  required?: boolean;
  disabled?: boolean;

  maxLength?: number;

  type?: 'text' | 'date';
  max?: string;
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  required = false,
  disabled = false,
  maxLength,
  type = 'text',
  max,
}: TextFieldProps) {
  return (
    <div className='min-w-0 space-y-2'>
      <label htmlFor={id} className='block text-sm font-medium'>
        {label}
      </label>

      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        maxLength={maxLength}
        max={max}
        spellCheck={false}
        className={inputClassName}
      />
    </div>
  );
}

/* ========================================
   PERSONAL INFORMATION LOADING STATE
======================================== */

function PersonalInformationSkeleton() {
  return (
    <section
      aria-busy='true'
      aria-label='Loading personal information'
      className='
        mx-auto max-w-[880px]
        space-y-6
      '>
      <LiquidSkeleton className='h-4 w-32' />

      <LiquidSkeleton className='h-10 w-64 max-w-full' />

      {Array.from({ length: 2 }).map((_, index) => (
        <div
          key={index}
          className='
              glass-card space-y-5
              rounded-[28px] border
              border-border p-6
            '>
          <LiquidSkeleton className='h-6 w-40' />

          <div className='grid gap-5 sm:grid-cols-2'>
            {Array.from({ length: 4 }).map((_, fieldIndex) => (
              <div key={fieldIndex} className='space-y-2'>
                <LiquidSkeleton className='h-4 w-24' />

                <LiquidSkeleton className='h-14 rounded-2xl' />
              </div>
            ))}
          </div>
        </div>
      ))}

      <LiquidSkeleton className='h-12 w-full rounded-full' />
    </section>
  );
}

/* ========================================
   PERSONAL INFORMATION FORM
======================================== */

function PersonalInformationForm({
  investor,
}: {
  investor: InvestorInformation;
}) {
  const router = useRouter();

  const { notify } = useLiquid();
  const { confirm } = useConfirm();

  const updateProfile = useMutation(api.profile.personal.update);

  /* FORM STATE */

  const [baseline, setBaseline] = useState(investor);

  const [values, setValues] = useState(() => getFormValues(investor));

  const [saving, setSaving] = useState(false);

  const [leaving, setLeaving] = useState(false);

  const [error, setError] = useState('');

  const busyRef = useRef(false);

  const busy = saving || leaving;

  const today = new Date().toISOString().slice(0, 10);

  /* UNSAVED CHANGE DETECTION */

  const originalValues = getFormValues(baseline);

  const dirty = (Object.keys(values) as Array<keyof FormValues>).some(
    (key) => values[key] !== originalValues[key],
  );

  /* CONCURRENT EDIT DETECTION */

  const changedElsewhere =
    investor.revision !== baseline.revision ||
    investor.firstName !== baseline.firstName ||
    investor.lastName !== baseline.lastName;

  /* REQUIRED FIELD VALIDATION */

  const valid =
    values.firstName.trim().length > 0 &&
    values.lastName.trim().length > 0 &&
    values.dateOfBirth.length > 0 &&
    values.dateOfBirth <= today &&
    values.country.trim().length > 0 &&
    values.addressLine1.trim().length > 0 &&
    values.city.trim().length > 0;

  /* UPDATE FORM FIELD */

  function setField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((previous) => ({
      ...previous,
      [key]: value,
    }));

    setError('');
  }

  /* RELOAD LATEST SAVED INFORMATION */

  function resetForm() {
    if (busyRef.current) return;

    setBaseline(investor);
    setValues(getFormValues(investor));
    setError('');
  }

  /* ======================================
     UNSAVED CHANGE CONFIRMATION
  ====================================== */

  async function handleCancel() {
    if (busyRef.current) return;

    busyRef.current = true;
    setLeaving(true);

    let navigating = false;

    try {
      if (dirty) {
        const approved = await confirm({
          title: 'Discard your changes?',

          description: 'Your unsaved personal information will be lost.',

          variant: 'warning',

          confirmLabel: 'Discard changes',

          cancelLabel: 'Keep editing',
        });

        if (!approved) return;
      }

      router.replace('/profile');

      navigating = true;
    } finally {
      if (!navigating) {
        busyRef.current = false;
        setLeaving(false);
      }
    }
  }

  /* ======================================
     SAVE EXTENDED PERSONAL INFORMATION
  ====================================== */

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busyRef.current || !valid || !dirty || changedElsewhere) {
      return;
    }

    busyRef.current = true;

    setSaving(true);
    setError('');

    let navigating = false;

    try {
      const result = await updateProfile({
        firstName: values.firstName,
        lastName: values.lastName,

        details: {
          dateOfBirth: values.dateOfBirth,

          gender: values.gender,

          country: values.country,

          addressLine1: values.addressLine1,
          addressLine2: values.addressLine2,

          city: values.city,
          region: values.region,
          postalCode: values.postalCode,
        },

        expectedRevision: baseline.revision,

        expectedFirstName: baseline.firstName,

        expectedLastName: baseline.lastName,
      });

      if (!result.ok) {
        const messages = {
          invalid_name: 'Enter valid first and last names.',

          invalid_date_of_birth:
            'Enter a valid date of birth that is not in the future.',

          invalid_address:
            'Check your residential address and complete the required fields.',

          profile_changed:
            'Your profile changed elsewhere. Reload the latest details before saving.',
        };

        const message = messages[result.reason];

        setError(message);

        notify({
          type: 'error',

          title: 'Unable to save information',

          message,

          durationMs: 6500,
        });

        return;
      }

      /* SUCCESSFUL DATABASE UPDATE */

      notify({
        type: 'success',

        title: 'Personal information saved',

        message: 'Your Netro AI profile has been updated.',
      });

      router.replace('/profile');

      navigating = true;
    } catch {
      const message =
        'Your changes could not be confirmed. Reload your latest information before trying again.';

      setError(message);

      notify({
        type: 'error',

        title: 'Unable to update profile',

        message,

        durationMs: 6500,
      });
    } finally {
      if (!navigating) {
        busyRef.current = false;
        setSaving(false);
      }
    }
  }

  return (
    <section
      aria-labelledby='personal-heading'
      className='
        netro-reveal mx-auto
        w-full min-w-0 max-w-[880px]
        space-y-6
      '>
      {/* BACK NAVIGATION */}

      <button
        type='button'
        disabled={busy}
        onClick={handleCancel}
        className='
          inline-flex items-center gap-2
          text-xs font-medium text-muted
          transition-colors hover:text-primary
          disabled:opacity-50
        '>
        <ArrowLeft size={16} aria-hidden='true' />
        Back to profile
      </button>

      {/* PAGE INTRODUCTION */}

      <div>
        <div
          className='
            flex size-14 items-center
            justify-center rounded-[20px]
            bg-primary-light text-primary
          '>
          <UserRoundPen size={27} strokeWidth={1.7} aria-hidden='true' />
        </div>

        <h1
          id='personal-heading'
          className='
            mt-5 text-[34px]
            font-semibold leading-tight
            tracking-[-0.055em]
            sm:text-[42px]
          '>
          Personal information
        </h1>

        <p
          className='
            mt-3 max-w-xl text-sm
            leading-relaxed text-muted
          '>
          Keep your personal details accurate for future identity verification.
        </p>
      </div>

      {/* ==================================
          PERSONAL INFORMATION FORM
      ================================== */}

      <form onSubmit={handleSubmit} aria-busy={saving} className='space-y-6'>
        {/* PERSONAL DETAILS CARD */}

        <section
          aria-labelledby='details-heading'
          className='
            glass-card space-y-6
            rounded-[28px] border
            border-border bg-white/90
            p-5 sm:p-8
          '>
          <div className='flex items-center gap-3'>
            <div
              className='
                flex size-11 shrink-0
                items-center justify-center
                rounded-[15px]
                bg-primary-light text-primary
              '>
              <Fingerprint size={23} strokeWidth={1.7} aria-hidden='true' />
            </div>

            <div>
              <h2 id='details-heading' className='text-lg font-semibold'>
                Personal details
              </h2>

              <p className='mt-1 text-xs text-muted'>
                Your basic identity information.
              </p>
            </div>
          </div>

          {/* NAME FIELDS */}

          <div className='grid gap-5 sm:grid-cols-2'>
            <TextField
              id='first-name'
              label='First name'
              value={values.firstName}
              onChange={(value) => setField('firstName', value)}
              placeholder='Enter first name'
              autoComplete='given-name'
              maxLength={80}
              required
              disabled={busy}
            />

            <TextField
              id='last-name'
              label='Last name'
              value={values.lastName}
              onChange={(value) => setField('lastName', value)}
              placeholder='Enter last name'
              autoComplete='family-name'
              maxLength={80}
              required
              disabled={busy}
            />
          </div>

          {/* DATE OF BIRTH AND GENDER */}

          <div className='grid gap-5 sm:grid-cols-2'>
            <TextField
              id='date-of-birth'
              label='Date of birth'
              type='date'
              value={values.dateOfBirth}
              onChange={(value) => setField('dateOfBirth', value)}
              autoComplete='bday'
              max={today}
              required
              disabled={busy}
            />

            <div className='min-w-0 space-y-2'>
              <label htmlFor='gender' className='block text-sm font-medium'>
                Gender
                <span className='ml-1 text-xs text-muted'>(optional)</span>
              </label>

              <div className='relative'>
                <select
                  id='gender'
                  name='gender'
                  value={values.gender ?? ''}
                  disabled={busy}
                  onChange={(event) => {
                    const value = event.target.value;

                    setField('gender', value === '' ? null : (value as Gender));
                  }}
                  className={`
                    ${inputClassName}
                    appearance-none pr-10
                  `}>
                  <option value=''>Select gender</option>

                  {genderOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <ChevronDown
                  size={18}
                  aria-hidden='true'
                  className='
                    pointer-events-none absolute
                    right-4 top-1/2
                    -translate-y-1/2
                    text-muted
                  '
                />
              </div>
            </div>
          </div>

          {/* PROTECTED EMAIL ADDRESS */}

          <div className='space-y-2'>
            <label htmlFor='registered-email' className='text-sm font-medium'>
              Email address
            </label>

            <div className='relative'>
              <input
                id='registered-email'
                type='email'
                value={investor.email}
                readOnly
                className={`
                  ${inputClassName}
                  bg-gray-100 pr-12
                  text-muted
                `}
              />

              <LockKeyhole
                size={18}
                aria-hidden='true'
                className='
                  pointer-events-none absolute
                  right-4 top-1/2
                  -translate-y-1/2
                  text-gray-400
                '
              />
            </div>

            <div
              className={`
                flex items-center gap-1.5
                text-xs

                ${investor.emailVerified ? 'text-emerald-700' : 'text-muted'}
              `}>
              <MailCheck size={15} aria-hidden='true' />

              {investor.emailVerified ? 'Email verified' : 'Email not verified'}

              <span className='text-muted'>· Protected</span>
            </div>
          </div>
        </section>

        {/* ==================================
            RESIDENTIAL ADDRESS CARD
        ================================== */}

        <section
          aria-labelledby='address-heading'
          className='
            glass-card space-y-6
            rounded-[28px] border
            border-border bg-white/90
            p-5 sm:p-8
          '>
          <div className='flex items-center gap-3'>
            <div
              className='
                flex size-11 shrink-0
                items-center justify-center
                rounded-[15px]
                bg-primary-light text-primary
              '>
              <MapPin size={23} strokeWidth={1.7} aria-hidden='true' />
            </div>

            <div>
              <h2 id='address-heading' className='text-lg font-semibold'>
                Residential address
              </h2>

              <p className='mt-1 text-xs text-muted'>
                Your current residential information.
              </p>
            </div>
          </div>

          {/* COUNTRY */}

          <TextField
            id='country'
            label='Country of residence'
            value={values.country}
            onChange={(value) => setField('country', value)}
            placeholder='Enter country of residence'
            autoComplete='country-name'
            maxLength={100}
            required
            disabled={busy}
          />

          {/* STREET ADDRESS */}

          <TextField
            id='address-line-1'
            label='Address line 1'
            value={values.addressLine1}
            onChange={(value) => setField('addressLine1', value)}
            placeholder='House number and street name'
            autoComplete='address-line1'
            maxLength={160}
            required
            disabled={busy}
          />

          <TextField
            id='address-line-2'
            label='Address line 2 (optional)'
            value={values.addressLine2}
            onChange={(value) => setField('addressLine2', value)}
            placeholder='Apartment, suite or building'
            autoComplete='address-line2'
            maxLength={160}
            disabled={busy}
          />

          {/* CITY AND REGION */}

          <div className='grid gap-5 sm:grid-cols-2'>
            <TextField
              id='city'
              label='City / Town'
              value={values.city}
              onChange={(value) => setField('city', value)}
              placeholder='Enter city'
              autoComplete='address-level2'
              maxLength={100}
              required
              disabled={busy}
            />

            <TextField
              id='region'
              label='State / Province / Region'
              value={values.region}
              onChange={(value) => setField('region', value)}
              placeholder='Enter state or region'
              autoComplete='address-level1'
              maxLength={100}
              disabled={busy}
            />
          </div>

          {/* POSTAL CODE */}

          <TextField
            id='postal-code'
            label='Postal / ZIP code'
            value={values.postalCode}
            onChange={(value) => setField('postalCode', value)}
            placeholder='Enter postal code, if applicable'
            autoComplete='postal-code'
            maxLength={24}
            disabled={busy}
          />

          <p className='text-[11px] text-muted'>
            State and postal code are optional where they do not apply to your
            address.
          </p>
        </section>

        {/* ==================================
            KYC AND PRIVACY NOTICE
        ================================== */}

        <div
          className='
            flex items-start gap-3
            rounded-[24px] border
            border-indigo-100
            bg-primary-light/70
            p-5
          '>
          <ShieldCheck
            size={23}
            strokeWidth={1.7}
            aria-hidden='true'
            className='shrink-0 text-primary'
          />

          <div className='min-w-0'>
            <h2 className='text-sm font-semibold'>Your information and KYC</h2>

            <p
              className='
                mt-2 text-xs leading-[1.8]
                text-muted
              '>
              Your personal information may be compared with verification
              documents during identity review. Saving this form does not verify
              your identity or activate financial services.
            </p>
          </div>
        </div>

        {/* DEVELOPMENT DATA NOTICE */}

        <div
          className='
            flex items-start gap-2
            text-xs leading-relaxed text-muted
          '>
          <Info size={16} aria-hidden='true' className='mt-0.5 shrink-0' />
          Development environment. Use synthetic personal information for
          testing.
        </div>

        {/* CONCURRENT EDIT WARNING */}

        {changedElsewhere && !saving && (
          <div
            role='status'
            className='
              rounded-[20px] border
              border-amber-200
              bg-amber-50 p-4
              text-xs text-amber-800
            '>
            Your personal information changed in another session.
            <button
              type='button'
              disabled={busy}
              onClick={resetForm}
              className='
                mt-3 flex items-center gap-2
                font-semibold underline
                underline-offset-4
              '>
              <RotateCcw size={15} aria-hidden='true' />
              Reload latest and discard draft
            </button>
          </div>
        )}

        {/* INLINE ERROR */}

        {error && (
          <p
            role='alert'
            className='
              rounded-[20px] border
              border-red-100 bg-red-50
              p-4 text-xs leading-relaxed
              text-red-700
            '>
            {error}
          </p>
        )}

        {/* ==================================
            FORM ACTIONS
        ================================== */}

        <div className='space-y-3'>
          <LiquidButton
            type='submit'
            loading={saving}
            loadingLabel='Saving information...'
            disabled={busy || !valid || !dirty || changedElsewhere}
            className='w-full'>
            <Check size={17} aria-hidden='true' />
            Save personal information
          </LiquidButton>

          <LiquidButton
            type='button'
            variant='secondary'
            onClick={handleCancel}
            disabled={busy}
            className='w-full'>
            {dirty ? 'Cancel' : 'Return to profile'}
          </LiquidButton>

          <p
            role='status'
            className='
              text-center text-[11px]
              text-muted
            '>
            {saving
              ? 'Saving your information...'
              : dirty
                ? 'You have unsaved changes.'
                : 'No unsaved changes.'}
          </p>
        </div>
      </form>
    </section>
  );
}

/* ========================================
   AUTHENTICATED PERSONAL INFORMATION
======================================== */

export default function PersonalInformation() {
  const investor = useQuery(api.profile.personal.get, {});

  if (investor === undefined) {
    return <PersonalInformationSkeleton />;
  }

  if (investor === null) {
    return (
      <p role='status' className='text-sm text-muted'>
        Your personal information is unavailable.
      </p>
    );
  }

  return <PersonalInformationForm key={investor.id} investor={investor} />;
}
