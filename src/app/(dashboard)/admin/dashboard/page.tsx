'use client';
import { useAuth } from '@/hooks/use-auth';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { UserManagement } from '@/components/admin/user-management';
import { Loader2 } from 'lucide-react';

export default function AdminDashboardPage() {
  const { role, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (role === 'teacher') {
        router.replace('/admin/courses');
      } else if (role !== 'admin') {
        router.replace('/dashboard');
      }
    }
  }, [role, loading, router]);

  if (loading || role !== 'admin') {
    return (
        <div className="flex h-[50vh] w-full items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
    );
  }
  
  return <UserManagement />;
}
