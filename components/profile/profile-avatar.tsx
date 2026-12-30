'use client';

import { useState } from 'react';

import Image from 'next/image';
import { useQuery } from 'convex/react';
import { UserRound } from 'lucide-react';

import { api } from '@/convex/_generated/api';

interface ProfileAvatarProps {
  firstName: string | null;
  lastName: string | null;

  size?: 'small' | 'large';
}

/* ========================================
   INITIALS FALLBACK
======================================== */

function getInitials(firstName: string | null, lastName: string | null) {
  return [firstName, lastName]
    .map((name) => name?.trim())
    .filter(Boolean)
    .map((name) => Array.from(name ?? '')[0])
    .join('')
    .toUpperCase();
}

/* ========================================
   AUTHENTICATED AVATAR IMAGE
======================================== */

function AvatarContent({
  version,
  initials,
  large,
}: {
  version: string | null;
  initials: string;
  large: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (version && !failed) {
    return (
      <Image
        src={`/api/profile/photo?v=${encodeURIComponent(version)}`}
        alt=''
        width={large ? 96 : 44}
        height={large ? 96 : 44}
        unoptimized
        onError={() => setFailed(true)}
        className='
          size-full rounded-full object-cover
        '
      />
    );
  }

  if (initials) {
    return (
      <span
        aria-hidden='true'
        className={
          large
            ? 'text-[32px] font-semibold tracking-tight'
            : 'text-sm font-semibold'
        }>
        {initials}
      </span>
    );
  }

  return (
    <UserRound size={large ? 40 : 20} strokeWidth={1.6} aria-hidden='true' />
  );
}

/* ========================================
   REUSABLE PROFILE AVATAR
======================================== */

export default function ProfileAvatar({
  firstName,
  lastName,
  size = 'small',
}: ProfileAvatarProps) {
  const photo = useQuery(api.profile.photos.current, {});

  const version = photo?.version ?? null;

  const large = size === 'large';

  const initials = getInitials(firstName, lastName);

  return (
    <div
      aria-hidden='true'
      className={`
        relative flex shrink-0
        items-center justify-center
        overflow-hidden rounded-full
        border border-indigo-100
        bg-primary-light text-primary

        ${large ? 'size-24' : 'size-11'}
      `}>
      <AvatarContent
        key={version ?? 'fallback'}
        version={version}
        initials={initials}
        large={large}
      />
    </div>
  );
}
