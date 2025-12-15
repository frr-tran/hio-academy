

'use client';
import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getTeacherCourses, Course } from '@/firebase/courses';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '../ui/skeleton';
import Link from 'next/link';
import { PlusCircle, BookCopy, ArrowRight, BarChart, Users, CheckCircle } from 'lucide-react';
import { Badge } from '../ui/badge';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useTranslation } from '@/hooks/use-translation';

export function TeacherDashboard() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const { t, language } = useTranslation();
  const welcomeImage = PlaceHolderImages.find(p => p.id === 'user-dashboard-welcome');


  useEffect(() => {
    async function fetchCourseData() {
      if (!user) return;
      setLoading(true);
      try {
        const teacherCourses = await getTeacherCourses(user.uid);
        setCourses(teacherCourses);
      } catch (error) {
        console.error("Không thể tìm nạp các khóa học của giáo viên:", error);
        toast({
          variant: 'destructive',
          title: t('error'),
          description: 'Đã xảy ra sự cố khi tìm nạp dữ liệu khóa học của bạn.',
        });
      } finally {
        setLoading(false);
      }
    }

    if (!authLoading && user) {
      fetchCourseData();
    }
  }, [user, authLoading, toast, t]);

  const stats = {
    totalCourses: courses.length,
    publishedCourses: courses.filter(c => c.status === 'published').length,
    draftCourses: courses.filter(c => c.status === 'draft').length,
  };

  const getCourseTitle = (course: Course) => {
    if (typeof course.title === 'object' && course.title !== null) {
      return (course.title as any)[language] || (course.title as any).vi;
    }
    return course.title as string;
  };
  
  const getCourseDescription = (course: Course) => {
      if (typeof course.description === 'object' && course.description !== null) {
        return (course.description as any)[language] || (course.description as any).vi;
      }
      return course.description as string;
    };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-headline">{t('teacher_dashboard')}</CardTitle>
          <CardDescription>{t('welcome_back_teacher', { name: user?.displayName || 'Teacher' })}</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">{t('total_courses')}</CardTitle>
                        <BookCopy className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.totalCourses}</div>
                        <p className="text-xs text-muted-foreground">{t('courses_created')}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">{t('published')}</CardTitle>
                        <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.publishedCourses}</div>
                        <p className="text-xs text-muted-foreground">{t('live_courses')}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">{t('drafts')}</CardTitle>
                        <BookCopy className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.draftCourses}</div>
                        <p className="text-xs text-muted-foreground">{t('courses_in_development')}</p>
                    </CardContent>
                </Card>
            </div>
        </CardContent>
        <CardFooter className="gap-4">
             <Button asChild>
                <Link href="/admin/courses/new">
                    <PlusCircle />
                    {t('create_new_course')}
                </Link>
            </Button>
            <Button asChild variant="secondary">
                <Link href="/admin/courses">
                    <BookCopy />
                    {t('manage_all_courses')}
                </Link>
            </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle>{t('my_courses')}</CardTitle>
            <CardDescription>{t('a_quick_overview_of_your_created_courses')}</CardDescription>
        </CardHeader>
        <CardContent>
            {loading ? (
                <div className="space-y-4">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                </div>
            ) : courses.length > 0 ? (
                <div className="space-y-4">
                    {courses.slice(0, 5).map(course => {
                        const title = getCourseTitle(course);
                        const description = getCourseDescription(course);
                        return (
                        <div key={course.id} className="flex items-center justify-between rounded-lg border p-4">
                            <div className="flex items-center gap-4 min-w-0">
                                <div className="hidden sm:block relative aspect-video w-24 rounded-md overflow-hidden bg-muted flex-shrink-0">
                                    <Image 
                                        src={course.thumbnailUrl || `https://picsum.photos/seed/${course.id}/160/90`}
                                        alt={title}
                                        fill
                                        className="object-cover"
                                    />
                                </div>
                                <div className="min-w-0">
                                    <h4 className="font-semibold line-clamp-1">{title}</h4>
                                    <div
                                        className="text-sm text-muted-foreground line-clamp-2 prose dark:prose-invert max-w-none max-h-[60px] overflow-hidden"
                                        dangerouslySetInnerHTML={{ __html: description }}
                                    />
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                <Badge variant={course.status === 'published' ? 'default' : 'secondary'} className="capitalize">{t(`${course.status}_status`)}</Badge>
                                <Button asChild variant="outline" size="sm">
                                    <Link href={`/admin/courses/${course.id}/analytics`}>
                                        <BarChart className="mr-2 h-4 w-4" /> {t('analytics')}
                                    </Link>
                                </Button>
                                <Button asChild size="sm">
                                    <Link href={`/admin/courses/${course.id}`}>
                                        {t('edit')} <ArrowRight className="ml-2 h-4 w-4" />
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    )})}
                </div>
            ) : (
                <div className="text-center py-10">
                    <p className="text-muted-foreground mb-4">{t('you_havent_created_any_courses')}</p>
                    <Button asChild>
                        <Link href="/admin/courses/new">
                            <PlusCircle className="mr-2"/>
                            {t('create_your_first_course')}
                        </Link>
                    </Button>
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
