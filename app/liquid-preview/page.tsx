import { notFound } from 'next/navigation';

import LiquidPreview from '@/components/liquid/liquid-preview';

export default function LiquidPreviewPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }

  return <LiquidPreview />;
}
