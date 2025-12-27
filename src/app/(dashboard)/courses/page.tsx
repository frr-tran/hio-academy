

'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { getAllCourses, Course, enrollInCourse, getUserEnrolledCourses, getCourseRatingDetails, getCourseById } from '@/firebase/courses';
import { getCourseFlowById, getAllCourseFlows, CourseFlow } from '@/firebase/course-flows';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Loader2, Search, CheckCircle, ArrowRight } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Image from 'next/image';
import { StarIcon } from '@/components/icons/star-icon';
import { useTranslation } from '@/hooks/use-translation';
import { DiscoveryCourseCard } from '@/components/user/course-carousel';
import { Popup, getPopupById } from '@/firebase/popups';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog";
import { getFunctions, httpsCallable } from 'firebase/functions';
import { initializeFirebase } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';

export type CourseWithRequirements = Course & {
    hasEnrollmentRequirements: boolean;
    enrollmentRequirements?: { triggerType: string, actions: { type: string; config?: any }[] }[];
};


export default function CoursesPage() {
  const [allCourses, setAllCourses] = useState<CourseWithRequirements[]>([]);
  const { user, loading: authLoading, enrolledCourseIds, fetchEnrolledCourses } = useAuth();
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [activePopup, setActivePopup] = useState<Popup | null>(null);
  const [popupContext, setPopupContext] = useState<{ courseId: string; flowId: string } | null>(null);
  
  const { t, language } = useTranslation();
  const { toast } = useToast();
  const router = useRouter();

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const [fetchedCourses, fetchedFlows] = await Promise.all([
        getAllCourses(),
        getAllCourseFlows()
      ]);

      const flowsById = new Map<string, CourseFlow>(fetchedFlows.map(f => [f.id, f]));

      const coursesWithRatings = await Promise.all(
        fetchedCourses.map(async (course) => {
            const ratingDetails = await getCourseRatingDetails(course.id);
            let hasRequirements = false;
            let requirements: { triggerType: string; actions: { type: string; config?: any }[] }[] = [];

            if (course.courseFlowId) {
                const flow = flowsById.get(course.courseFlowId);
                const beforeEnrollTrigger = flow?.triggerGroups.find(tg => tg.triggerType === 'before-enroll');
                if (flow && beforeEnrollTrigger && beforeEnrollTrigger.actions.length > 0) {
                    hasRequirements = true;
                    requirements = flow.triggerGroups; // Pass all trigger groups
                }
            }
            
            return {
                ...course,
                averageRating: ratingDetails.averageRating,
                ratingCount: ratingDetails.ratingCount,
                hasEnrollmentRequirements: hasRequirements,
                enrollmentRequirements: requirements,
            };
        })
      );
      setAllCourses(coursesWithRatings);
    } catch (error) {
      console.error('Không thể tìm nạp khóa học:', error);
      toast({
        variant: 'destructive',
        title: t('error_loading_course_data'),
        description: t('error_loading_course_data_desc'),
      });
    } finally {
      setLoading(false);
    }
  }, [toast, t]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);


  const getTranslation = (field: string | { vi: string, en: string }, lang: 'vi' | 'en') => {
    if (typeof field === 'string') return field;
    return field[lang] || field.vi;
  };

  const filteredCourses = useMemo(() => {
    const lowercasedQuery = searchTerm.toLowerCase();
    return allCourses.filter(course =>
      getTranslation(course.title, language).toLowerCase().includes(lowercasedQuery) ||
      getTranslation(course.description, language).toLowerCase().includes(lowercasedQuery) ||
      course.level.toLowerCase().includes(lowercasedQuery)
    );
  }, [searchTerm, allCourses, language]);

  const myCourses = useMemo(() => {
    return filteredCourses.filter(course => enrolledCourseIds.has(course.id));
  }, [filteredCourses, enrolledCourseIds]);


  const handleEnroll = async (courseId: string) => {
    if (!user) {
        toast({ variant: "destructive", title: t('not_logged_in_error'), description: t('must_log_in_to_enroll') });
        return;
    }
    setEnrolling(courseId);
    try {
        const course = await getCourseById(courseId);
        if (course?.courseFlowId) {
            const flow = await getCourseFlowById(course.courseFlowId);
            const beforeEnrollTrigger = flow?.triggerGroups.find(tg => tg.triggerType === 'before-enroll');
            if (beforeEnrollTrigger && beforeEnrollTrigger.actions.length > 0) {
                const firstAction = beforeEnrollTrigger.actions[0];
                if (firstAction.type === 'quiz' && firstAction.config?.quizId) {
                    router.push(`/quiz/${firstAction.config.quizId}?courseId=${courseId}`);
                    setEnrolling(null);
                    return;
                }
                if (firstAction.type === 'book-appointment') {
                    router.push(`/appointment/book?courseId=${courseId}&flowId=${course.courseFlowId}`);
                    setEnrolling(null);
                    return;
                }
                if (firstAction.type === 'popup-display' && firstAction.config?.popupId) {
                    const popupData = await getPopupById(firstAction.config.popupId);
                    if (popupData) {
                        setPopupContext({ courseId, flowId: course.courseFlowId });
                        setActivePopup(popupData);
                    }
                    setEnrolling(null);
                    return;
                }
            }
        }

        // If no flow or no pre-enroll action, enroll directly
        await enrollInCourse(user.uid, courseId);
        await fetchEnrolledCourses(); // Refresh enrolled courses in context
        toast({ title: t('enrolled_success'), description: t('enrolled_success_desc') });
        router.push(`/courses/${courseId}`);
    } catch (error) {
        console.error("Đăng ký không thành công:", error);
        toast({ variant: "destructive", title: t('enroll_failed'), description: t('enroll_failed_desc') });
    } finally {
        // Only stop loading if we haven't navigated away
        const currentPath = window.location.pathname;
        if (currentPath === '/courses') {
            setEnrolling(null);
        }
    }
  }

   const handleConfirmPopup = async () => {
    if (!user || !popupContext) {
        setActivePopup(null);
        return;
    }

    const { courseId } = popupContext;
    setActivePopup(null);
    setPopupContext(null);
    setEnrolling(courseId); // Show loading on the correct button

    try {
        const { firestore, functions } = initializeFirebase();
        
        // 1. Record that the user has completed this popup step
        const flowSubmissionRef = doc(firestore, `courses/${courseId}/flowSubmissions/${user.uid}`);
        await setDoc(flowSubmissionRef, { popupAction: 'passed' }, { merge: true });

        // 2. Trigger the cloud function to check if all requirements are met
        const checkEnrollmentFunction = httpsCallable(functions, 'checkAndEnrollUserAfterSubmission');
        await checkEnrollmentFunction({ userId: user.uid, courseId: courseId });

        toast({
            title: "Đã xác nhận",
            description: "Hệ thống đang kiểm tra yêu cầu và sẽ tự động ghi danh bạn nếu đủ điều kiện.",
        });
        // Optionally refresh enrolled courses to reflect new enrollments
        await fetchEnrolledCourses();

    } catch (error) {
        console.error("Lỗi khi xử lý đóng popup:", error);
        toast({
            variant: "destructive",
            title: "Lỗi",
            description: "Đã xảy ra lỗi khi ghi nhận hành động của bạn. Vui lòng thử lại.",
        });
    } finally {
        setEnrolling(null);
    }
};
  
  const CourseGrid = ({ courses }: { courses: CourseWithRequirements[] }) => {
    if (loading || authLoading) {
       return (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
                <Card key={i}>
                <CardHeader className="p-0">
                    <Skeleton className="h-40 w-full rounded-t-lg" />
                </CardHeader>
                <CardContent className="space-y-4 p-4">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                </CardContent>
                <CardFooter className="p-4">
                    <Skeleton className="h-10 w-full" />
                </CardFooter>
                </Card>
            ))}
            </div>
       );
    }

    if (courses.length === 0) {
        return (
             <Card>
                <CardContent className="h-48 flex items-center justify-center text-center">
                    <p className="text-muted-foreground">{t('no_courses_found_search')}</p>
                </CardContent>
            </Card>
        )
    }

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {courses.map((course) => {
            const isEnrolled = enrolledCourseIds.has(course.id);
            if (isEnrolled) {
                // In a real app, you might want a different card for enrolled courses.
                // For now, we are filtering them out from this grid, as they are in "My Courses"
                return null;
            }
            return (
              <DiscoveryCourseCard 
                key={course.id} 
                course={course} 
                onEnroll={handleEnroll}
                isEnrolling={enrolling === course.id}
              />
            )
        })}
        </div>
    )
  }

  return (
    <>
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-headline">{t('discover_our_courses')}</CardTitle>
          <CardDescription>{t('browse_course_catalog')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative mb-4 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('search_courses')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 w-full"
            />
          </div>
        </CardContent>
      </Card>
      
        <Tabs defaultValue="all" className="w-full">
            <TabsList className="grid w-full grid-cols-2 max-w-md bg-muted/80 backdrop-blur-sm rounded-[14px]">
                <TabsTrigger value="all" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('all_courses')}</TabsTrigger>
                <TabsTrigger value="my-courses" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('my_courses')}</TabsTrigger>
            </TabsList>
            <TabsContent value="all" className="mt-6">
                <CourseGrid courses={filteredCourses.filter(c => !enrolledCourseIds.has(c.id))} />
            </TabsContent>
            <TabsContent value="my-courses" className="mt-6">
                 <CourseGrid courses={myCourses} />
            </TabsContent>
        </Tabs>
    </div>
    
    <Dialog open={!!activePopup} onOpenChange={(isOpen) => !isOpen && setActivePopup(null)}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{activePopup?.title}</DialogTitle>
            </DialogHeader>
            {activePopup?.contentType === 'html' ? (
                <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: activePopup?.content || '' }} />
            ) : (
                <p className="whitespace-pre-wrap">{activePopup?.content}</p>
            )}
            <DialogFooter>
                <Button onClick={handleConfirmPopup}>{t('close')}</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
    </>
  );
}
