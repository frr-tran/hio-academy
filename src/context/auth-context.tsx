'use client';

import React, { createContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { useUser } from '@/firebase';
import { getUserRole, UserProfile, Role } from '@/firebase/auth';
import type { User } from 'firebase/auth';
import { getDoc, doc, setDoc, serverTimestamp, getFirestore, collection, getDocs, query, orderBy, Timestamp, updateDoc, Firestore } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { CourseWithProgress, getEnrolledCoursesWithProgress } from '@/firebase/courses';
import { getMessaging, getToken, onMessage } from 'firebase/messaging';
import { FirebaseApp } from 'firebase/app';
import { getRedirectResult } from 'firebase/auth';


// Function to setup Firebase Cloud Messaging
const setupFCM = async (app: FirebaseApp, firestore: Firestore, userId: string) => {
    try {
        console.log('[FCM] Starting setup...');

        // Strictly guard: requires Notifications + Service Worker (for real browsers/PWA).
        const hasWindow = typeof window !== 'undefined';
        const hasNotification = hasWindow && 'Notification' in window;
        const hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

        if (!hasNotification || !hasServiceWorker) {
            console.log('[FCM] Notification or ServiceWorker APIs are not supported in this environment. Skipping web FCM setup.');
            return;
        }

        console.log('[FCM] Notification and ServiceWorker APIs are supported.');
        const permission = await Notification.requestPermission();
        console.log(`[FCM] Notification permission status: ${permission}`);

        if (permission === 'granted') {
            const messaging = getMessaging(app);

            // Foreground messages
            onMessage(messaging, (payload) => {
                console.log('Foreground message', payload);
                // TODO: show your toast/in-app notification here
            });

            const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
            if (!vapidKey) {
                console.error("[FCM] VAPID key is not configured in env (NEXT_PUBLIC_FIREBASE_VAPID_KEY).");
                return;
            }

            console.log('[FCM] Registering service worker...');
            const swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
            console.log('[FCM] Service worker registered:', swRegistration);

            console.log('[FCM] Getting FCM token...');
            const fcmToken = await getToken(messaging, {
                vapidKey,
                serviceWorkerRegistration: swRegistration
            });

            if (fcmToken) {
                console.log("[FCM] Token received:", fcmToken);
                const tokenDocRef = doc(firestore, 'fcmTokens', fcmToken);
                console.log('[FCM] Saving token to Firestore...');
                await setDoc(tokenDocRef, {
                    userId,
                    token: fcmToken,
                    osType: 'Web',
                    createdAt: serverTimestamp(),
                }, { merge: true });
                console.log('[FCM] Token saved successfully.');
            } else {
                console.warn("[FCM] No registration token available. Request permission to generate one.");
            }
        } else {
            console.log('[FCM] Notification permission denied.');
        }
    } catch (error) {
        console.error('[FCM] An error occurred during setup:', error);
    }
};


interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  role: Role | null;
  loading: boolean;
  enrolledCourses: CourseWithProgress[];
  enrolledCourseIds: Set<string>;
  fetchEnrolledCourses: () => Promise<void>;
  forceRefreshUserProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Define mobile bridge functions on the window object
declare global {
    interface Window {
        nativeApp?: {}; // This object will be injected by the native mobile apps
        onAndroidFcmToken?: (token: string) => void;
        onIosFcmToken?: (token: string) => void;
        Android?: any; // Optional: some apps inject Android interface
        webkit?: any;  // Optional: iOS WebKit message handlers
    }
}

// Helper to check if running in a native WebView
const isNativeWebView = () => {
    if (typeof window === 'undefined') return false;

    // 1) Explicit injected object by the native app (your existing mechanism)
    if ((window as any).nativeApp !== undefined) return true;

    // 2) Android interface commonly injected
    if (typeof (window as any).Android !== 'undefined') return true;

    // 3) iOS WebKit bridge presence
    if (typeof (window as any).webkit !== 'undefined' && (window as any).webkit.messageHandlers) return true;

    // 4) Heuristic via user agent (best-effort, not solely relied upon)
    const ua = navigator.userAgent || '';
    const isAndroidWV = /\bVersion\/\d+\.\d+ Chrome\/\d+\.\d+ Mobile Safari\/\d+\.\d+.*; wv\)/i.test(ua) || ua.includes('wv');
    const isIosWKWebView = /\bAppleWebKit\/\d+(\.\d+)?\b/i.test(ua) && !ua.includes('Safari');

    return isAndroidWV || isIosWKWebView;
};


export function AuthProvider({ children }: { children: ReactNode }) {
  const { user: firebaseUser, isUserLoading } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [enrolledCourses, setEnrolledCourses] = useState<CourseWithProgress[]>([]);
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [isRedirectProcessing, setIsRedirectProcessing] = useState(true);

  useEffect(() => {
    const { auth, firestore } = initializeFirebase();
    getRedirectResult(auth)
      .then(async (result) => {
        if (result) {
          const user = result.user;
          const userDocRef = doc(firestore, 'users', user.uid);
          const docSnap = await getDoc(userDocRef);
          if (!docSnap.exists()) {
            const userProfileData = {
              name: user.displayName!,
              email: user.email!,
              role: 'user' as Role,
              createdAt: Timestamp.now(),
              onboardingCompleted: false,
            };
            await setDoc(userDocRef, userProfileData);
          }
        }
      })
      .catch((error) => {
        console.error("Error processing Google sign-in redirect:", error);
      })
      .finally(() => {
        setIsRedirectProcessing(false);
      });
  }, []);

  const fetchUserProfile = useCallback(async (user: User | null) => {
    if (user) {
      const { firestore } = initializeFirebase();
      const userDocRef = doc(firestore, 'users', user.uid);
      try {
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const userProfile = userDoc.data() as UserProfile;
          setProfile(userProfile);
          setRole(userProfile.role);
        } else {
          // Fallback if doc doesn't exist but user does
          const userRole = await getUserRole(user.uid);
          setRole(userRole);
          setProfile(null);
        }
      } catch (error) {
        console.error("Failed to fetch user profile:", error);
        setProfile(null);
        setRole(null);
      }
    } else {
      setProfile(null);
      setRole(null);
    }
  }, []);

  const forceRefreshUserProfile = useCallback(async () => {
    if (firebaseUser) {
        setLoading(true);
        await fetchUserProfile(firebaseUser);
        setLoading(false);
    }
  }, [firebaseUser, fetchUserProfile]);

  const fetchEnrolledCourses = useCallback(async () => {
    if (firebaseUser) {
      try {
        const courses = await getEnrolledCoursesWithProgress(firebaseUser.uid);
        setEnrolledCourses(courses);
        setEnrolledCourseIds(new Set(courses.map(c => c.id)));
      } catch (error) {
        console.error("Failed to fetch enrolled courses:", error);
        setEnrolledCourses([]);
        setEnrolledCourseIds(new Set());
      }
    } else {
      setEnrolledCourses([]);
      setEnrolledCourseIds(new Set());
    }
  }, [firebaseUser]);

    // Setup Mobile Bridge and FCM on user authentication
    useEffect(() => {
        if (firebaseUser) {
            const { firebaseApp, firestore } = initializeFirebase();

            // Only setup web push if NOT in a native WebView and capabilities exist
            const inNativeWebView = isNativeWebView();
            const hasNotifications = typeof window !== 'undefined' && 'Notification' in window;
            const hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

            if (!inNativeWebView && hasNotifications && hasServiceWorker) {
                setupFCM(firebaseApp, firestore, firebaseUser.uid);
            } else if (inNativeWebView) {
                console.log('[FCM] Detected native WebView. Skipping Web Push setup and relying on native token bridge.');
            }

            const registerMobileToken = async (token: string, platform: 'Android' | 'iOS') => {
                if (!firebaseUser) {
                    console.log("[FCM Bridge] User not logged in, aborting token registration.");
                    return;
                }
                try {
                    const tokenDocRef = doc(firestore, 'fcmTokens', token);
                    await setDoc(tokenDocRef, {
                        userId: firebaseUser.uid,
                        token: token,
                        osType: platform,
                        createdAt: serverTimestamp(),
                    }, { merge: true });
                    console.log(`[FCM Bridge] Successfully registered ${platform} token.`);
                } catch (error) {
                    console.error(`[FCM Bridge] Failed to register ${platform} token via Firestore:`, error);
                }
            };

            window.onAndroidFcmToken = (token) => registerMobileToken(token, 'Android');
            window.onIosFcmToken = (token) => registerMobileToken(token, 'iOS');
        } else {
            // Clear bridge functions on sign-out
            delete window.onAndroidFcmToken;
            delete window.onIosFcmToken;
        }

        // Cleanup on component unmount
        return () => {
            delete window.onAndroidFcmToken;
            delete window.onIosFcmToken;
        };
    }, [firebaseUser]);

  useEffect(() => {
    async function fetchAllData() {
        if (firebaseUser) {
            setLoading(true);
            await Promise.all([
              fetchUserProfile(firebaseUser),
              fetchEnrolledCourses(),
            ]);
            setLoading(false);
        } else {
            setProfile(null);
            setRole(null);
            setEnrolledCourses([]);
            setEnrolledCourseIds(new Set());
            setLoading(false);
        }
    }

    if (!isUserLoading && !isRedirectProcessing) {
        fetchAllData();
    }
  }, [firebaseUser, isUserLoading, isRedirectProcessing, fetchUserProfile, fetchEnrolledCourses]);

  const value = {
    user: firebaseUser,
    profile,
    role,
    loading: isUserLoading || loading || isRedirectProcessing,
    enrolledCourses,
    enrolledCourseIds,
    fetchEnrolledCourses,
    forceRefreshUserProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
