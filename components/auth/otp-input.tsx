'use client';

import { useEffect, useRef, type ClipboardEvent } from 'react';

interface OtpInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  focusOnMount?: boolean;
}

/* ========================================
   NETRO AI — SIX-DIGIT OTP INPUT
======================================== */

export default function OtpInput({
  id,
  value,
  onChange,
  disabled = false,
  invalid = false,
  describedBy,
  focusOnMount = false,
}: OtpInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function normalizeCode(input: string) {
    return input.replace(/\D/g, '').slice(0, 6);
  }

  useEffect(() => {
    if (focusOnMount) {
      inputRef.current?.focus();
    }
  }, [focusOnMount]);

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();

    const pasted = event.clipboardData.getData('text');

    const digits = normalizeCode(pasted);

    if (digits) {
      onChange(digits);
    }
  }

  return (
    <div
      className={`
        group relative rounded-2xl
        focus-within:ring-2
        focus-within:ring-primary/30
        focus-within:ring-offset-4
        ${disabled ? 'opacity-60' : ''}
      `}>
      {/* ACCESSIBLE NATIVE INPUT */}

      <input
        ref={inputRef}
        id={id}
        name='otp'
        type='text'
        inputMode='numeric'
        autoComplete='one-time-code'
        autoCapitalize='none'
        spellCheck={false}
        value={value}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onChange={(event) => onChange(normalizeCode(event.target.value))}
        onPaste={handlePaste}
        className='
          absolute inset-0 z-10
          size-full cursor-text
          text-base opacity-0
          disabled:cursor-not-allowed
        '
      />

      {/* VISUAL DIGIT SLOTS */}

      <div aria-hidden='true' className='grid grid-cols-6 gap-1.5 sm:gap-2'>
        {Array.from({ length: 6 }, (_, index) => {
          const digit = value[index] ?? '';

          const nextSlot = index === value.length;

          return (
            <div
              key={index}
              className={`
                flex h-14 min-w-0
                items-center justify-center
                rounded-[14px] border
                bg-surface text-xl font-semibold
                tabular-nums transition-colors
                sm:h-16 sm:text-2xl

                ${
                  invalid
                    ? 'border-red-300 bg-red-50'
                    : digit
                      ? 'border-indigo-200 bg-primary-light/60'
                      : 'border-border'
                }

                ${
                  nextSlot && !invalid
                    ? 'group-focus-within:border-primary'
                    : ''
                }
              `}>
              {digit || (
                <span
                  className='
                    size-1 rounded-full
                    bg-muted/30
                  '
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
