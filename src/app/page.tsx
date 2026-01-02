'use client';
import { useAuth } from '@/hooks/use-auth';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * A client-side component that handles redirection based on auth state.
 * It renders nothing, preventing an infinite loop during compilation that
 * can occur with router.replace in a component that tries to render UI.
 */
function Redirector() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (user) {
        router.replace('/dashboard');
      } else {
        router.replace('/login');
      }
    }
  }, [user, loading, router]);

  // This component must return null to prevent rendering during the redirect.
  return null;
}

export default Redirector;
