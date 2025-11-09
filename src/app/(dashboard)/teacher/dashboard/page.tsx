'use client';
import { useAuth } from '@/hooks/use-auth';
import { TeacherDashboard } from '@/components/teacher/teacher-dashboard';
import { Loader2 } from 'lucide-react';
import { AssistantFAB } from '@/components/assistant/assistant-trigger';


export default function TeacherDashboardPage() {
  const { loading, user } = useAuth();

  if (loading || !user) {
    return (
      <div className="flex h-[50vh] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <TeacherDashboard />
      <AssistantFAB contextType="dashboard" className="bottom-20 md:bottom-6" />
    </>
  );
}
