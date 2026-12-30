import type { Metadata } from 'next';

import LiquidError from '@/components/liquid/liquid-error';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return <LiquidError type='404' />;
}
