'use client';

import { createContext, useState, useEffect, ReactNode } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { getUserRole } from './auth'; // see implementation below
import { auth } from './config';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';

type Role = 'user' | 'admin' | 'teacher' | null;

interface AuthContextType {
  user: FirebaseUser | null;
  role: Role;
  loading: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!alive) return;

      setLoading(true);

      if (!fbUser) {
        if (alive) {
          setUser(null);
          setRole(null);
          setLoading(false);
        }
        return;
      }

      setUser(fbUser);

      try {
        const r = await getUserRole(fbUser.uid);
        if (!alive) return;

        const normalized: Role =
          r === 'admin' || r === 'teacher' || r === 'user' ? r : null;

        if (r !== normalized) {
          console.warn('getUserRole returned unexpected value:', r);
        }

        setRole(normalized);
      } catch (err) {
        console.error('getUserRole failed:', err);
        if (alive) setRole(null);
      } finally {
        if (alive) setLoading(false);
      }
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const value = { user, role, loading };

  return (
    <AuthContext.Provider value={value}>
      {children}
      <FirebaseErrorListener />
    </AuthContext.Provider>
  );
}