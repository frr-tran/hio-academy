
'use client';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { CourseProgressChart } from '@/components/user/charts';
import { useState, useEffect, useMemo } from 'react';
import { getEnrolledCoursesWithProgress, CourseWithProgress } from '@/lib/firebase/courses';
import { slugify } from '@/lib/utils';
import { Skeleton } from '../ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { Button } from '../ui/button';
import Link from 'next/link';
import { ArrowRight, BookOpen, Search } from 'lucide-react';
import { Progress } from '../ui/progress';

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

        try {
            const coursesData = await getEnrolledCoursesWithProgress(user.uid);
            setCoursesWithProgress(coursesData);
        } catch (error) {
            console.error("Không thể tìm nạp tiến độ khóa học của người dùng:", error);
            toast({
                variant: 'destructive',
                title: 'Lỗi tải bảng điều khiển',
                description: 'Đã xảy ra sự cố khi tìm nạp dữ liệu khóa học của bạn.',
            });
        } finally {
            setLoading(false);
        }
    }

    if (!authLoading && user) {
        fetchCourseData();
    } else if (!authLoading) {
        setLoading(false);
    }
  }, [user, authLoading, toast]);
  
  const recentCourses = useMemo(() => {
    return [...coursesWithProgress]
        .sort((a,b) => (b.lastViewedAt?.getTime() || 0) - (a.lastViewedAt?.getTime() || 0))
        .slice(0,3);
  }, [coursesWithProgress]);

  return (
    <div className="grid gap-6">
        <Card>
            <CardHeader>
                <CardTitle className="text-3xl font-headline">Chào mừng, {user?.displayName || user?.email}!</CardTitle>
                <CardDescription>Đây là bảng điều khiển cá nhân của bạn cho HioAcademy.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col md:flex-row items-center gap-6">
                    <div className="flex-1 space-y-4">
                        <p>Bạn đã đăng nhập thành công. Đây là nơi hành trình học tập và nội dung được cá nhân hóa của bạn sẽ bắt đầu.</p>
                        <p>Khám phá các khóa học của bạn, theo dõi tiến độ và kết nối với cộng đồng. Chúng tôi rất vui khi có bạn tham gia!</p>
                         {coursesWithProgress.length === 0 && !loading && (
                            <div className="pt-2">
                                <Button asChild>
                                    <Link href="/courses">
                                        <Search className="mr-2 h-4 w-4" />
                                        Khám phá các khóa học
                                    </Link>
                                </Button>
                            </div>
                        )}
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

        <Card>
            <CardHeader>
                <CardTitle>Khóa học gần đây</CardTitle>
                <CardDescription>Tiếp tục từ nơi bạn đã dừng lại.</CardDescription>
            </CardHeader>
            <CardContent>
                 {loading ? (
                    <div className="space-y-4">
                        <Skeleton className="h-20 w-full" />
                        <Skeleton className="h-20 w-full" />
                    </div>
                ) : recentCourses.length > 0 ? (
                    <div className="space-y-4">
                        {recentCourses.map(course => (
                             <div key={course.id} className="flex items-center justify-between rounded-lg border p-4">
                                <div className="flex items-center gap-4 flex-1 min-w-0">
                                    <div className="hidden sm:block aspect-video w-24 rounded-md overflow-hidden bg-muted">
                                    {course.videoUrl ? (
                                        <video
                                            src={`${course.videoUrl}#t=0.1`}
                                            preload="metadata"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <Image 
                                            src={`https://picsum.photos/seed/${course.id}/160/90`}
                                            width={160}
                                            height={90}
                                            alt={course.title}
                                            className="w-full h-full object-cover"
                                            data-ai-hint="online course"
                                        />
                                    )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <Link href={`/courses/${course.id}`}>
                                            <h4 className="font-semibold truncate hover:underline">{course.title}</h4>
                                        </Link>
                                        <div 
                                            className="text-sm text-muted-foreground line-clamp-1 prose dark:prose-invert max-w-none"
                                            dangerouslySetInnerHTML={{ __html: course.description }}
                                        />
                                        <div className="mt-2 flex items-center gap-2">
                                            <Progress value={course.progress} className="w-full max-w-xs" />
                                            <span className="text-xs font-semibold text-muted-foreground">{course.progress.toFixed(0)}%</span>
                                        </div>
                                    </div>
                                </div>
                                 <Button asChild size="sm">
                                    <Link href={`/courses/${course.id}/lessons/${course.lastViewedLessonSlug || (course.modules.length > 0 ? slugify(course.modules[0].title) : '')}`}>
                                        {course.progress > 0 ? 'Tiếp tục học' : 'Bắt đầu học'} <ArrowRight className="ml-2 h-4 w-4" />
                                    </Link>
                                </Button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-10">
                        <p className="text-muted-foreground mb-4">Bạn chưa bắt đầu khóa học nào.</p>
                        <Button asChild>
                            <Link href="/courses">
                                <BookOpen className="mr-2" /> Khám phá các khóa học
                            </Link>
                        </Button>
                    </div>
                )}
            </CardContent>
            {coursesWithProgress.length > 0 && (
                <CardFooter>
                     <Button asChild variant="secondary" className="w-full">
                        <Link href="/courses">
                            Xem tất cả các khóa học đã đăng ký
                        </Link>
                    </Button>
                </CardFooter>
            )}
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
