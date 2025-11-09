
'use client';

import { useAuth } from '@/hooks/use-auth';
import { UserDashboard } from '@/components/user/user-dashboard';
import { TeacherDashboard } from '@/components/teacher/teacher-dashboard';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { AssistantFAB } from '@/components/assistant/assistant-trigger';

export default function DashboardPage() {
  const { role, loading, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && role === 'admin') {
      router.replace('/admin/dashboard');
    }
  }, [role, loading, router]);

  if (loading || role === 'admin' || !user) {
    return (
      <div className="flex h-[50vh] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  
  const dashboard = role === 'teacher' ? <TeacherDashboard /> : <UserDashboard />;

  return (
    <>
      {dashboard}
      <AssistantFAB contextType="dashboard" className="bottom-20 md:bottom-6" />
    </>
  );
}
