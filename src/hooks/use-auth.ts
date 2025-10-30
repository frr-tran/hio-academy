'use client';
import { useState, useEffect } from 'react';
import { useUser } from '@/firebase';
import { getUserRole, UserProfile } from '@/firebase/auth'; // Import UserProfile
import type { Role } from '@/firebase/auth';
import type { User } from 'firebase/auth';
import { getDoc, doc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';


interface AuthState {
  user: User | null;
  profile: UserProfile | null; // Add profile to state
  role: Role | null;
  loading: boolean;
}

export const useAuth = (): AuthState => {
  const { user: firebaseUser, isUserLoading } = useUser();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchUserData() {
      if (firebaseUser) {
        const { firestore } = initializeFirebase();
        const userDocRef = doc(firestore, 'users', firebaseUser.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const userProfile = userDoc.data() as UserProfile;
          setProfile(userProfile);
          setRole(userProfile.role);
        } else {
          // Fallback for edge cases where profile might not exist yet
          const userRole = await getUserRole(firebaseUser.uid);
          setRole(userRole);
          setProfile(null);
        }
      } else {
        setRole(null);
        setProfile(null);
      }
      setLoading(false);
    }
    
    if (!isUserLoading) {
        fetchUserData();
    }
  }, [firebaseUser, isUserLoading]);

  return { user: firebaseUser, profile, role, loading: isUserLoading || loading };
};
