'use client';

import { RuntimeLiquidError } from '@/components/liquid/liquid-error';

interface ErrorPageProps {
  error: unknown;
  retry?: () => void;
  unstable_retry?: () => void;
  reset?: () => void;
}

export default function ErrorPage(props: ErrorPageProps) {
  return <RuntimeLiquidError {...props} />;
}
