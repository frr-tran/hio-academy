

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
        console.error("Không thể tìm nạp các khóa học của giáo viên:", error);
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
          <CardTitle className="text-3xl font-headline">Bảng điều khiển giáo viên</CardTitle>
          <CardDescription>Chào mừng trở lại, {user?.displayName}! Quản lý các khóa học của bạn và xem tác động của bạn.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Tổng số khóa học</CardTitle>
                        <BookCopy className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.totalCourses}</div>
                        <p className="text-xs text-muted-foreground">khóa học đã tạo</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Đã xuất bản</CardTitle>
                        <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.publishedCourses}</div>
                        <p className="text-xs text-muted-foreground">khóa học đang hoạt động</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Bản nháp</CardTitle>
                        <BookCopy className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{loading ? <Skeleton className="h-8 w-12" /> : stats.draftCourses}</div>
                        <p className="text-xs text-muted-foreground">khóa học đang phát triển</p>
                    </CardContent>
                </Card>
            </div>
        </CardContent>
        <CardFooter className="gap-4">
             <Button asChild>
                <Link href="/admin/courses/new">
                    <PlusCircle />
                    Tạo khóa học mới
                </Link>
            </Button>
            <Button asChild variant="secondary">
                <Link href="/admin/courses">
                    <BookCopy />
                    Quản lý tất cả khóa học
                </Link>
            </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle>Khóa học của tôi</CardTitle>
            <CardDescription>Tổng quan nhanh về các khóa học bạn đã tạo.</CardDescription>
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
                    {courses.slice(0, 5).map(course => (
                        <div key={course.id} className="flex items-center justify-between rounded-lg border p-4">
                            <div className="flex items-center gap-4 min-w-0">
                                <div className="hidden sm:block aspect-video w-24 rounded-md overflow-hidden bg-muted flex-shrink-0">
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
                                <div className="min-w-0">
                                    <h4 className="font-semibold line-clamp-1">{course.title}</h4>
                                    <div
                                        className="text-sm text-muted-foreground line-clamp-2 prose dark:prose-invert max-w-none"
                                        dangerouslySetInnerHTML={{ __html: course.description }}
                                    />
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                <Badge variant={course.status === 'published' ? 'default' : 'secondary'} className="capitalize">{course.status}</Badge>
                                <Button asChild variant="outline" size="sm">
                                    <Link href={`/admin/courses/${course.id}/analytics`}>
                                        <BarChart className="mr-2 h-4 w-4" /> Phân tích
                                    </Link>
                                </Button>
                                <Button asChild size="sm">
                                    <Link href={`/admin/courses/${course.id}`}>
                                        Chỉnh sửa <ArrowRight className="ml-2 h-4 w-4" />
                                    </Link>
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-10">
                    <p className="text-muted-foreground mb-4">Bạn chưa tạo khóa học nào.</p>
                    <Button asChild>
                        <Link href="/admin/courses/new">
                            <PlusCircle className="mr-2"/>
                            Tạo khóa học đầu tiên của bạn
                        </Link>
                    </Button>
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
