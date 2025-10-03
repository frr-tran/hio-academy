
'use client';

import { useAuth } from '@/hooks/use-auth';
import { UserDashboard } from '@/components/user/user-dashboard';
import { TeacherDashboard } from '@/components/teacher/teacher-dashboard';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function DashboardPage() {
  const { role, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && role === 'admin') {
      router.replace('/admin/dashboard');
    }
  }, [role, loading, router]);

  if (loading || role === 'admin') {
    return (
      <div className="flex h-[50vh] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (role === 'teacher') {
    return <TeacherDashboard />;
  }

  return <UserDashboard />;
}
