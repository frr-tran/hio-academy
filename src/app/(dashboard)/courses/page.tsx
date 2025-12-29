

'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { getAllCourses, Course, enrollInCourse, getCourseRatingDetails } from '@/firebase/courses';
import { getCourseFlowById, getAllCourseFlows, CourseFlow } from '@/firebase/course-flows';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Loader2, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/hooks/use-translation';
import { DiscoveryCourseCard, EnrolledCourseCard } from '@/components/user/course-carousel';
import { CourseWithProgress } from '@/firebase/courses';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { initializeFirebase } from '@/firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { checkAndEnrollUserAfterSubmission } from '@/firebase/quizzes';
import { getSubmissionStatus } from '@/firebase/submissions';
import { checkAppointmentStatus } from '@/firebase/appointments';
import { PopupDisplayDialog } from '@/components/user/course-carousel';
import { getPopupById, Popup } from '@/firebase/popups';


export type CourseWithRequirements = Course & {
    hasEnrollmentRequirements: boolean;
    enrollmentRequirements?: { triggerType: string, actions: { type: string; config?: any }[] }[];
};


export default function CoursesPage() {
  const [allCourses, setAllCourses] = useState<CourseWithRequirements[]>([]);
  const { user, loading: authLoading, enrolledCourseIds, enrolledCourses, fetchEnrolledCourses } = useAuth();
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [enrolling, setEnrolling] = useState<string | null>(null);
  
  const { t, language } = useTranslation();
  const { toast } = useToast();
  const router = useRouter();
  
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [activePopup, setActivePopup] = useState<Popup | null>(null);
  const [popupCourseContext, setPopupCourseContext] = useState<string | null>(null);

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
                    requirements = flow.triggerGroups;
                }
            }
            
            return {
                ...course,
                ...ratingDetails,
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


  const handleEnroll = async (courseId: string) => {
    if (!user) {
        toast({ variant: "destructive", title: t('not_logged_in_error'), description: t('must_log_in_to_enroll') });
        router.push('/login');
        return;
    }

    setEnrolling(courseId);
    try {
        const courseToEnroll = allCourses.find(c => c.id === courseId);
        if (!courseToEnroll) throw new Error("Course not found");

        const { firestore } = initializeFirebase();

        // If the course has no pre-enrollment requirements, enroll directly.
        if (!courseToEnroll.hasEnrollmentRequirements) {
            await enrollInCourse(user.uid, courseId);
            await fetchEnrolledCourses();
            toast({ title: t('enrolled_success'), description: t('enrolled_success_desc') });
            router.push(`/courses/${courseId}`);
            return;
        }

        // --- Logic for courses WITH requirements ---
        const flowSubmissionRef = doc(firestore, `courses/${courseId}/flowSubmissions/${user.uid}`);
        let flowSubmissionSnap = await getDoc(flowSubmissionRef);

        // 1. Create the user's flow submission document if it doesn't exist
        if (!flowSubmissionSnap.exists()) {
            const courseFlow = await getCourseFlowById(courseToEnroll.courseFlowId!);
            if (!courseFlow) throw new Error("Course flow definition not found.");

            const submissionData = {
                userId: user.uid,
                courseId: courseId,
                flowId: courseToEnroll.courseFlowId,
                triggerGroups: courseFlow.triggerGroups.map(group => ({
                    ...group,
                    actions: group.actions.map(action => ({
                        ...action,
                        status: 'not-started',
                        updatedAt: null,
                    })),
                })),
            };
            await setDoc(flowSubmissionRef, submissionData);
            flowSubmissionSnap = await getDoc(flowSubmissionRef); // Re-fetch the newly created doc
        }
        
        // 2. Check the flow status to find the next action
        const result = await checkAndEnrollUserAfterSubmission(user.uid, courseId);
        
        if (result.status === 'enrolled') {
            await fetchEnrolledCourses();
            toast({ title: t('enrolled_success'), description: t('enrolled_success_desc') });
            router.push(`/courses/${courseId}`);
        } else if (result.status === 'pending' && result.nextAction) {
            const { type, config, triggerType } = result.nextAction;
            // 3. Navigate to the next required action
            if (type === 'quiz' && config?.quizId) {
                router.push(`/quiz/${config.quizId}?courseId=${courseId}&triggerType=${triggerType}`);
            } else if (type === 'book-appointment') {
                router.push(`/appointment/book?courseId=${courseId}&triggerType=${triggerType}`);
            } else if (type === 'popup-display' && config?.popupId) {
                 const popupData = await getPopupById(config.popupId);
                 setActivePopup(popupData || null);
                 setPopupCourseContext(courseId);
                 setIsPopupOpen(true);
            } else {
                 throw new Error("Next action is defined but has no valid navigation target.");
            }
        } else {
             // This case might happen if all actions are done but enrollment somehow failed.
            await enrollInCourse(user.uid, courseId);
            await fetchEnrolledCourses();
            router.push(`/courses/${courseId}`);
        }

    } catch (error: any) {
        console.error("Enrollment process failed:", error);
        toast({ variant: "destructive", title: t('enroll_failed'), description: error.message || t('enroll_failed_desc') });
    } finally {
        setEnrolling(null);
    }
  }

  const handleConfirmPopup = async () => {
    if (!user || !popupCourseContext) return;
    setIsPopupOpen(false);
    setActivePopup(null);
    // After confirming, re-trigger the enroll/next-action check for the correct course
    await handleEnroll(popupCourseContext);
    setPopupCourseContext(null);
  };


  const CourseGrid = ({ courses, type }: { courses: (CourseWithRequirements | CourseWithProgress)[], type: 'discovery' | 'enrolled' }) => {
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
            if (type === 'discovery') {
                return (
                    <DiscoveryCourseCard 
                        key={course.id} 
                        course={course as CourseWithRequirements} 
                        onEnroll={handleEnroll}
                        isEnrolling={enrolling === course.id}
                    />
                )
            }
            if (type === 'enrolled') {
                return <EnrolledCourseCard key={course.id} course={course as CourseWithProgress} />
            }
            return null;
        })}
        </div>
    )
  }

  return (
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
                <CourseGrid courses={filteredCourses.filter(c => !enrolledCourseIds.has(c.id))} type="discovery" />
            </TabsContent>
            <TabsContent value="my-courses" className="mt-6">
                 <CourseGrid courses={enrolledCourses} type="enrolled" />
            </TabsContent>
        </Tabs>

        <PopupDisplayDialog 
            open={isPopupOpen}
            onOpenChange={setIsPopupOpen}
            popup={activePopup}
            onConfirm={handleConfirmPopup}
            courseId={popupCourseContext}
        />
    </div>
  );
}

    

    
