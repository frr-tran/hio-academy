'use client';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { UserActivityChart, CourseProgressChart } from '@/components/user/charts';

export function UserDashboard() {
  const { user } = useAuth();
  const welcomeImage = PlaceHolderImages.find(p => p.id === 'user-dashboard-welcome');

  return (
    <div className="grid gap-6">
        <Card>
            <CardHeader>
                <CardTitle className="text-3xl font-headline">Welcome, {user?.displayName || user?.email}!</CardTitle>
                <CardDescription>This is your personal dashboard for HioAcademy.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col md:flex-row items-center gap-6">
                    <div className="flex-1 space-y-4">
                        <p>You have successfully logged in with the 'user' role. This is where your personalized content and learning journey will begin.</p>
                        <p>Explore your courses, track your progress, and connect with the community. We're excited to have you on board!</p>
                    </div>
                     {welcomeImage && <div className="flex-shrink-0">
                        <Image
                            src={welcomeImage.imageUrl}
                            alt={welcomeImage.description}
                            width={400}
                            height={300}
                            className="rounded-lg shadow-md"
                            data-ai-hint={welcomeImage.imageHint}
                        />
                    </div>}
                </div>
            </CardContent>
        </Card>
        <div className="grid md:grid-cols-2 gap-6">
            <UserActivityChart />
            <CourseProgressChart />
        </div>
    </div>
  );
}
