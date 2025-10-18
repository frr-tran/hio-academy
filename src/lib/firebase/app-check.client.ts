'use client';

import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { app } from '@/firebase/config';

// This file must be imported in a root client component (e.g., layout.tsx)
// to ensure App Check is initialized on app load.

if (typeof window !== 'undefined') {
  if (!(window as any)._appCheckInitialized) { // Avoid re-initializing
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(
          process.env.NEXT_PUBLIC_FIREBASE_RECAPTCHA_SITE_KEY!
        ),
        isTokenAutoRefreshEnabled: true,
      });
      (window as any)._appCheckInitialized = true;
      console.log('Firebase App Check initialized successfully.');
    } catch (error) {
      console.error('Firebase App Check initialization failed:', error);
    }
  }
}
