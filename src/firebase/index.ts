'use client';

import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore, setLogLevel } from 'firebase/firestore';
import { getAuth, Auth } from 'firebase/auth';
import { getStorage, Storage } from 'firebase/storage';
import { firebaseConfig } from './config';
import { AppProviders } from '@/components/app-providers';


interface FirebaseServices {
  firebaseApp: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
  storage: Storage;
}

let firebaseServices: FirebaseServices | null = null;

export function initializeFirebase(): FirebaseServices {
  if (firebaseServices) {
    return firebaseServices;
  }

  const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  const firestore = getFirestore(app);
  const auth = getAuth(app);
  const storage = getStorage(app);
  
  // Tắt tất cả các log của Firestore để làm sạch console.
  setLogLevel('silent');

  firebaseServices = { firebaseApp: app, firestore, auth, storage };
  return firebaseServices;
}

export * from './provider';
// export * from './client-provider'; - This is now handled by AppProviders
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './errors';
export * from './error-emitter';
export { AppProviders as FirebaseClientProvider }; // Re-export for compatibility if needed elsewhere
