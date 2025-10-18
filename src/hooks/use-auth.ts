'use client';
import { useState, useEffect } from 'react';
import { useUser } from '@/firebase';
import { getUserRole } from '@/lib/firebase/auth';
import type { Role } from '@/lib/firebase/auth-context-type';
import type { User } from 'firebase/auth';

interface AuthState {
  user: User | null;
  role: Role;
  loading: boolean;
}

export const useAuth = (): AuthState => {
  const { user: firebaseUser, isUserLoading } = useUser();
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchRole() {
      if (firebaseUser) {
        const userRole = await getUserRole(firebaseUser.uid);
        setRole(userRole);
      } else {
        setRole(null);
      }
      setLoading(false);
    }
    
    if (!isUserLoading) {
        fetchRole();
    }
  }, [firebaseUser, isUserLoading]);

  return { user: firebaseUser, role, loading: isUserLoading || loading };
};
