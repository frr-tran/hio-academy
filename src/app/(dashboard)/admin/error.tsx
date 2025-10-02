'use client';

import { useEffect } from 'react';

export default function AdminError({ error, reset }: { error: any; reset: () => void }) {
  useEffect(() => {
    // Log đầy đủ (stack, cause, nguyên mẫu Firestore/Supabase/etc.)
    console.error('[ADMIN ERROR]', error, { stack: error?.stack, cause: (error as any)?.cause });
  }, [error]);

  return (
    <main className="p-6">
      <h1 className="text-lg font-semibold text-red-600">Admin runtime error</h1>
      <pre className="mt-4 whitespace-pre-wrap text-sm">
        {String(error?.message || error)}
        {'\n\n'}Stack:{'\n'}{error?.stack}
        {'\n\n'}Cause:{'\n'}{JSON.stringify((error as any)?.cause ?? null, null, 2)}
      </pre>
      <button className="mt-4 px-3 py-2 rounded bg-neutral-900 text-white" onClick={() => reset()}>
        Try again
      </button>
    </main>
  );
}
