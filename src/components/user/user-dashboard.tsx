'use client';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { CourseProgressChart } from '@/components/user/charts';
import { useState, useEffect } from 'react';
import { Course, getEnrolledCoursesWithProgress } from '@/lib/firebase/courses';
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
