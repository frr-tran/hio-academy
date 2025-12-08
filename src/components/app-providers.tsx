
'use client';

import React, { useMemo } from 'react';
import { Toaster } from "@/components/ui/toaster";
import { LanguageProvider } from '@/context/language-context';
import { AuthProvider } from '@/context/auth-context';
import { FirebaseProvider } from '@/firebase/provider';
import { initializeFirebase } from '@/firebase';

export function AppProviders({ children }: { children: React.ReactNode }) {
  const firebaseServices = useMemo(() => {
    // Initialize Firebase on the client side, once per component mount.
    return initializeFirebase();
  }, []); // Empty dependency array ensures this runs only once on mount

  return (
    <LanguageProvider>
      <FirebaseProvider
        firebaseApp={firebaseServices.firebaseApp}
        auth={firebaseServices.auth}
        firestore={firebaseServices.firestore}
        storage={firebaseServices.storage}
      >
        <AuthProvider>
          {children}
          <Toaster />
        </AuthProvider>
      </FirebaseProvider>
    </LanguageProvider>
  );
}
