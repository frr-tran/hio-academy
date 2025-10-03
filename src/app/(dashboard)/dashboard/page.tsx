
'use client';

import { useAuth } from '@/hooks/use-auth';
import { UserDashboard } from '@/components/user/user-dashboard';
import { TeacherDashboard } from '@/components/teacher/teacher-dashboard';
import { Loader2 } from 'lucide-react';

export default function DashboardPage() {
  const { role, loading } = useAuth();

  if (loading) {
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
