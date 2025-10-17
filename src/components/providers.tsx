'use client';

import React from 'react';
import { AuthProvider } from '@/lib/firebase/auth-context';
import { Toaster } from "@/components/ui/toaster";
import { LanguageProvider } from '@/context/language-context';
import '@/lib/firebase/app-check.client'; // Initialize Firebase App Check

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <AuthProvider>
        {children}
        <Toaster />
      </AuthProvider>
    </LanguageProvider>
  );
}
