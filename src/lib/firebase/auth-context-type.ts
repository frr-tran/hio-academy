import { createContext } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';

export type Role = 'user' | 'admin' | 'teacher' | null;

export interface AuthContextType {
  user: FirebaseUser | null;
  role: Role;
  loading: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
