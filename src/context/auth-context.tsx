'use client';

import React, { createContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { useUser } from '@/firebase';
import { getUserRole, UserProfile, Role } from '@/firebase/auth';
import type { User } from 'firebase/auth';
import { getDoc, doc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { CourseWithProgress, getEnrolledCoursesWithProgress } from '@/firebase/courses';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  role: Role | null;
  loading: boolean;
  enrolledCourses: CourseWithProgress[];
  enrolledCourseIds: Set<string>;
  fetchEnrolledCourses: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { user: firebaseUser, isUserLoading } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [enrolledCourses, setEnrolledCourses] = useState<CourseWithProgress[]>([]);
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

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

  useEffect(() => {
    async function fetchUserData() {
      if (firebaseUser) {
        setLoading(true);
        const { firestore } = initializeFirebase();
        const userDocRef = doc(firestore, 'users', firebaseUser.uid);
        
        try {
            const userDoc = await getDoc(userDocRef);
            if (userDoc.exists()) {
              const userProfile = userDoc.data() as UserProfile;
              setProfile(userProfile);
              setRole(userProfile.role);
            } else {
              const userRole = await getUserRole(firebaseUser.uid);
              setRole(userRole);
              setProfile(null);
            }
            // Fetch enrolled courses after user data is loaded
            await fetchEnrolledCourses();
        } catch (error) {
            console.error("Failed to fetch user data:", error);
            setProfile(null);
            setRole(null);
        } finally {
            setLoading(false);
        }
      } else {
        setRole(null);
        setProfile(null);
        setEnrolledCourses([]);
        setEnrolledCourseIds(new Set());
        setLoading(false);
      }
    }
    
    if (!isUserLoading) {
        fetchUserData();
    }
  }, [firebaseUser, isUserLoading, fetchEnrolledCourses]);

  const value = {
    user: firebaseUser,
    profile,
    role,
    loading: isUserLoading || loading,
    enrolledCourses,
    enrolledCourseIds,
    fetchEnrolledCourses,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
