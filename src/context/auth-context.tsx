'use client';

import React, { createContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { useUser } from '@/firebase';
import { getUserRole, UserProfile, Role } from '@/firebase/auth';
import type { User } from 'firebase/auth';
import { getDoc, doc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { CourseWithProgress, getEnrolledCoursesWithProgress } from '@/firebase/courses';
import { setupFCM } from '@/firebase/fcm';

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
        onAndroidFcmToken?: (token: string) => void;
        onIosFcmToken?: (token: string) => void;
    }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { user: firebaseUser, isUserLoading } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [enrolledCourses, setEnrolledCourses] = useState<CourseWithProgress[]>([]);
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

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
            // 1. Setup Web Push Notifications
            setupFCM(firebaseApp, firestore, firebaseUser.uid);

            // 2. Setup Mobile to Web Bridge
            const registerMobileToken = async (token: string, platform: 'android_webview' | 'ios_webview') => {
                try {
                    const idToken = await firebaseUser.getIdToken();
                    await fetch('/api/mobile/fcm/register', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${idToken}`,
                        },
                        body: JSON.stringify({ token, platform }),
                    });
                } catch (error) {
                    console.error(`Failed to register ${platform} token:`, error);
                }
            };

            window.onAndroidFcmToken = (token) => registerMobileToken(token, 'android_webview');
            window.onIosFcmToken = (token) => registerMobileToken(token, 'ios_webview');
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

    if (!isUserLoading) {
        fetchAllData();
    }
  }, [firebaseUser, isUserLoading, fetchUserProfile, fetchEnrolledCourses]);

  const value = {
    user: firebaseUser,
    profile,
    role,
    loading: isUserLoading || loading,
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
