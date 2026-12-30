import { notFound } from 'next/navigation';

import BackendPreview from '@/components/providers/backend-preview';

export default function BackendPreviewPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }

  return <BackendPreview />;
}
