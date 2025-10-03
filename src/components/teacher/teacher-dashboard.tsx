
'use client';
import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getTeacherCourses, Course } from '@/lib/firebase/courses';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '../ui/skeleton';
import Link from 'next/link';
import { PlusCircle, BookCopy, ArrowRight, BarChart, Users, CheckCircle } from 'lucide-react';
import { Badge } from '../ui/badge';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';

export function TeacherDashboard() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const welcomeImage = PlaceHolderImages.find(p => p.id === 'user-dashboard-welcome');


  useEffect(() => {
    async function fetchCourseData() {
      if (!user) return;
      setLoading(true);
      try {
        const teacherCourses = await getTeacherCourses(user.uid);
        setCourses(teacherCourses);
      } catch (error) {
        console.error("Failed to fetch teacher's courses:", error);
        toast({
          variant: 'destructive',
          title: 'Error Loading Dashboard',
          description: 'There was a problem fetching your course data.',
        });
      } finally {
        setLoading(false);
      }
    }

    if (!authLoading && user) {
      fetchCourseData();
    }
  }, [user, authLoading, toast]);

  const stats = {
    totalCourses: courses.length,
    publishedCourses: courses.filter(c => c.status === 'published').length,
    draftCourses: courses.filter(c => c.status === 'draft').length,
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-headline">Teacher Dashboard</CardTitle>
          <CardDescription>Welcome back, {user?.displayName}! Manage your courses and view your impact.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Courses</CardTitle>
                        <BookCopy className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.totalCourses}</div>
                        <p className="text-xs text-muted-foreground">courses created</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Published</CardTitle>
                        <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.publishedCourses}</div>
                        <p className="text-xs text-muted-foreground">courses are live</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Drafts</CardTitle>
                        <BookCopy className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.draftCourses}</div>
                        <p className="text-xs text-muted-foreground">courses in development</p>
                    </CardContent>
                </Card>
            </div>
        </CardContent>
        <CardFooter className="gap-4">
             <Button asChild>
                <Link href="/admin/courses/new">
                    <PlusCircle />
                    Create New Course
                </Link>
            </Button>
            <Button asChild variant="secondary">
                <Link href="/admin/courses">
                    <BookCopy />
                    Manage All Courses
                </Link>
            </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle>My Courses</CardTitle>
            <CardDescription>A quick overview of the courses you've created.</CardDescription>
        </CardHeader>
        <CardContent>
            {loading ? (
                <div className="space-y-4">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                </div>
            ) : courses.length > 0 ? (
                <div className="space-y-4">
                    {courses.slice(0, 5).map(course => (
                        <div key={course.id} className="flex items-center justify-between rounded-lg border p-4">
                            <div className="flex items-center gap-4">
                                <div className="aspect-video w-24 rounded-md overflow-hidden bg-muted flex items-center justify-center">
                                     {course.videoUrl ? (
                                        <video
                                            src={`${course.videoUrl}#t=0.1`}
                                            preload="metadata"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <Image 
                                            src={`https://picsum.photos/seed/${course.id}/400/225`}
                                            width={160}
                                            height={90}
                                            alt={course.title}
                                            className="w-full h-full object-cover"
                                            data-ai-hint="online course"
                                        />
                                    )}
                                </div>
                                <div>
                                    <h4 className="font-semibold">{course.title}</h4>
                                    <p className="text-sm text-muted-foreground">{course.description.substring(0, 80)}...</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-4">
                                <Badge variant={course.status === 'published' ? 'default' : 'secondary'} className="capitalize">{course.status}</Badge>
                                <Button asChild variant="ghost" size="sm">
                                    <Link href={`/admin/courses/${course.id}/analytics`}>
                                        <BarChart className="mr-2 h-4 w-4" /> Analytics
                                    </Link>
                                </Button>
                                <Button asChild size="sm">
                                    <Link href={`/admin/courses/${course.id}`}>
                                        Edit <ArrowRight className="ml-2 h-4 w-4" />
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-12">
                    <p className="text-muted-foreground mb-4">You haven&apos;t created any courses yet.</p>
                    <Button asChild>
                        <Link href="/admin/courses/new">
                            <PlusCircle />
                            Create Your First Course
                        </Link>
                    </Button>
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
