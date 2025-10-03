'use client';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { CourseProgressChart } from '@/components/user/charts';
import { useState, useEffect } from 'react';
import { Course, getLessonProgressForCourse, getUserEnrolledCourses, getAllCourses } from '@/lib/firebase/courses';
import { slugify } from '@/lib/utils';
import { Skeleton } from '../ui/skeleton';
import { useToast } from '@/hooks/use-toast';

interface CourseWithProgress extends Course {
    progress: number;
}

export function UserDashboard() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const welcomeImage = PlaceHolderImages.find(p => p.id === 'user-dashboard-welcome');
  const [coursesWithProgress, setCoursesWithProgress] = useState<CourseWithProgress[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCourseData() {
        if (!user) return;
        setLoading(true);

        const [enrolledCourseIds, allPublicCourses] = await Promise.all([
            getUserEnrolledCourses(user.uid),
            getAllCourses() 
        ]);

        const enrolledCourses = allPublicCourses.filter(course => enrolledCourseIds.includes(course.id));

        const coursesData = await Promise.all(
            enrolledCourses.map(async (course) => {
                const progressMap = await getLessonProgressForCourse(user.uid, course.id);
                const completedModules = course.modules.filter(m => progressMap.get(`${course.id}_${slugify(m.title)}`)?.completed).length;
                const totalModules = course.modules.length;
                const progressPercentage = totalModules > 0 ? (completedModules / totalModules) * 100 : 0;
                return {
                    ...course,
                    progress: progressPercentage,
                };
            })
        );
        setCoursesWithProgress(coursesData);
        setLoading(false);
    }

    if (!authLoading && user) {
        fetchCourseData().catch(error => {
            console.error("Failed to fetch user's course progress:", error);
             toast({
                variant: 'destructive',
                title: 'Error Loading Dashboard',
                description: 'There was a problem fetching your course data.',
            });
            setLoading(false);
        });
    } else if (!authLoading) {
        setLoading(false);
    }
  }, [user, authLoading, toast]);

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
                        <p>You have successfully logged in. This is where your personalized content and learning journey will begin.</p>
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
        <div className="grid gap-6">
            {loading ? (
                 <Card>
                    <CardHeader>
                        <Skeleton className="h-6 w-1/3" />
                        <Skeleton className="h-4 w-1/2" />
                    </CardHeader>
                    <CardContent>
                        <Skeleton className="h-[300px] w-full" />
                    </CardContent>
                </Card>
            ) : (
                <CourseProgressChart courses={coursesWithProgress} />
            )}
        </div>
    </div>
  );
}
