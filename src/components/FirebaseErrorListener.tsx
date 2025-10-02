'use client';

import { useEffect, useState } from 'react';
import { errorEmitter } from '@/lib/firebase/error-emitter';
import { FirestorePermissionError } from '@/lib/firebase/errors';

export function FirebaseErrorListener() {
  const [error, setError] = useState<FirestorePermissionError | null>(null);

  useEffect(() => {
    const handler = (e: FirestorePermissionError) => {
      console.info('Contextual error received. Throwing to overlay.', e.context);
      setError(e);
    };

    errorEmitter.on('permission-error', handler);

    return () => {
      errorEmitter.off('permission-error', handler);
    };
  }, []);

  if (error) {
    // Throwing the error will cause Next.js's development error overlay to appear.
    throw error;
  }

  return null;
}
