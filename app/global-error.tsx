'use client';

import './globals.css';

import { RuntimeLiquidError } from '@/components/liquid/liquid-error';

interface GlobalErrorProps {
  error: unknown;
  retry?: () => void;
  unstable_retry?: () => void;
  reset?: () => void;
}

export default function GlobalError(props: GlobalErrorProps) {
  return (
    <html lang='en'>
      <body
        style={{
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}>
        <title>System interruption | Netro AI</title>

        <RuntimeLiquidError {...props} />
      </body>
    </html>
  );
}
