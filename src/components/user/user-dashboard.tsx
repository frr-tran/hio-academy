
'use client';
import { useAuth } from '@/hooks/use-auth';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useState, useEffect, useMemo } from 'react';
import { getEnrolledCoursesWithProgress, CourseWithProgress, getAllCourses, getCourseRatingDetails } from '@/lib/firebase/courses';
import { Skeleton } from '../ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { Button } from '../ui/button';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CourseCarousel } from './course-carousel';
import { Course } from '@/lib/firebase/courses';

type CourseWithRating = Course & { averageRating: number; ratingCount: number };

export function UserDashboard() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const welcomeImage = PlaceHolderImages.find(p => p.id === 'user-dashboard-welcome');
  const [enrolledCourses, setEnrolledCourses] = useState<CourseWithProgress[]>([]);
  const [recommendedCourses, setRecommendedCourses] = useState<CourseWithRating[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCourseData() {
        if (!user) return;
        setLoading(true);

        try {
            const [enrolledData, allCoursesData] = await Promise.all([
                getEnrolledCoursesWithProgress(user.uid),
                getAllCourses()
            ]);
            
            const coursesWithRatings = await Promise.all(
              allCoursesData.map(async (course) => {
                  const ratingDetails = await getCourseRatingDetails(course.id);
                  return { ...course, ...ratingDetails };
              })
            );

            setEnrolledCourses(enrolledData);

            const enrolledIds = new Set(enrolledData.map(c => c.id));
            setRecommendedCourses(coursesWithRatings.filter(c => !enrolledIds.has(c.id)));

        } catch (error) {
            console.error("Không thể tìm nạp dữ liệu khóa học:", error);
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
    return [...enrolledCourses]
        .sort((a,b) => (b.lastViewedAt?.getTime() || 0) - (a.lastViewedAt?.getTime() || 0));
  }, [enrolledCourses]);

  return (
    <div className="space-y-8">
        <div className="relative w-full bg-yellow-100 dark:bg-yellow-900/30 p-8 rounded-lg overflow-hidden flex items-center">
            <div className="flex-1 space-y-4 z-10">
                <h1 className="text-4xl font-bold font-headline text-yellow-900 dark:text-yellow-100">Chào mừng, {user?.displayName || user?.email}!</h1>
                <p className="text-yellow-800 dark:text-yellow-200 max-w-2xl">
                    Học tập là một hành trình khám phá. Hãy tiếp tục xây dựng các kỹ năng để biến ngày mai của bạn trở nên tốt đẹp hơn.
                </p>
                 <Button asChild className="bg-white text-black hover:bg-gray-200">
                    <Link href="/courses">
                        Khám phá các khóa học <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
            </div>
            {welcomeImage && <div className="hidden md:block absolute right-0 bottom-0 h-full w-1/3">
                <Image
                    src={"https://picsum.photos/seed/udemy-astro/600/400"}
                    alt={"Astronaut illustration"}
                    fill
                    style={{ objectFit: 'contain' }}
                    className="opacity-80"
                    data-ai-hint="astronaut illustration"
                />
            </div>}
        </div>

       {loading ? (
           <div className="space-y-4">
               <Skeleton className="h-8 w-64" />
               <div className="flex space-x-4">
                    <Skeleton className="h-64 w-72" />
                    <Skeleton className="h-64 w-72" />
                    <Skeleton className="h-64 w-72" />
               </div>
           </div>
       ) : recentCourses.length > 0 ? (
            <CourseCarousel 
                title="Hãy bắt đầu học nào"
                courses={recentCourses}
                type="enrolled"
            />
       ) : null}
        
       {loading ? (
           <div className="space-y-4">
               <Skeleton className="h-8 w-64" />
               <div className="flex space-x-4">
                    <Skeleton className="h-64 w-72" />
                    <Skeleton className="h-64 w-72" />
                    <Skeleton className="h-64 w-72" />
               </div>
           </div>
       ) : recommendedCourses.length > 0 ? (
            <CourseCarousel
                title="Những gì cần học tiếp theo"
                courses={recommendedCourses}
                type="discovery"
            />
       ) : null}
    </div>
  );
}
