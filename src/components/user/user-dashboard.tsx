'use client';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import Image from 'next/image';

export function UserDashboard() {
  const { user } = useAuth();

  return (
    <div className="grid gap-6">
        <Card>
            <CardHeader>
                <CardTitle className="text-3xl">Welcome, {user?.displayName || user?.email}!</CardTitle>
                <CardDescription>This is your personal dashboard for HioAcademy.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col md:flex-row items-center gap-6">
                    <div className="flex-1 space-y-4">
                        <p>You have successfully logged in with the 'user' role. This is where your personalized content and learning journey will begin.</p>
                        <p>Explore your courses, track your progress, and connect with the community. We're excited to have you on board!</p>
                    </div>
                     <div className="flex-shrink-0">
                        <Image
                            src="https://picsum.photos/seed/hio-user/400/300"
                            alt="E-learning illustration"
                            width={400}
                            height={300}
                            className="rounded-lg shadow-md"
                            data-ai-hint="learning online"
                        />
                    </div>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
