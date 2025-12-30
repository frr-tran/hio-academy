'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { CourseWithRequirements } from '@/models/course';
import { CourseWithProgress } from '@/firebase/courses';
import { enrollInCourse } from '@/firebase/courses';
import { checkAndEnrollUserAfterSubmission } from '@/firebase/quizzes';
import { getPopupById, Popup } from '@/firebase/popups';
import { Skeleton } from '../ui/skeleton';
import { Card, CardContent } from '../ui/card';
import { DiscoveryCourseCard, EnrolledCourseCard, PopupDisplayDialog } from './course-carousel';
import { useTranslation } from '@/hooks/use-translation';


interface CourseGridProps {
  courses?: (CourseWithRequirements | CourseWithProgress)[];
  isLoading: boolean;
  type: 'discovery' | 'enrolled';
}

export function CourseGrid({ courses: initialCourses, isLoading, type }: CourseGridProps) {
  const { user, enrolledCourses, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const { t } = useTranslation();

  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [activePopup, setActivePopup] = useState<Popup | null>(null);
  const [popupCourseContext, setPopupCourseContext] = useState<string | null>(null);

  const coursesToDisplay = type === 'enrolled' ? enrolledCourses : initialCourses;

  const handleEnroll = async (courseId: string, nextAction?: any) => {
    if (!user) {
        toast({ variant: "destructive", title: t('not_logged_in_error'), description: t('must_log_in_to_enroll') });
        router.push('/login');
        return;
    }

    setEnrolling(courseId);

    try {
        if (nextAction) {
             const { type, config, triggerType } = nextAction;
            let path = '#';
            if (type === 'quiz' && config?.quizId) {
                path = `/quiz/${config.quizId}?courseId=${courseId}&triggerType=${triggerType}`;
            } else if (type === 'book-appointment' && config?.appointmentSettingId) {
                path = `/appointment/book?courseId=${courseId}&triggerType=${triggerType}&appointmentSettingId=${config.appointmentSettingId}`;
            } else if (type === 'popup-display' && config?.popupId) {
                const popupData = await getPopupById(config.popupId);
                setActivePopup(popupData || null);
                setPopupCourseContext(courseId);
                setIsPopupOpen(true);
                setEnrolling(null);
                return;
            }
            router.push(path);
            return;
        }

        const result = await checkAndEnrollUserAfterSubmission(user.uid, courseId);
        
        if (result.status === 'enrolled') {
            await fetchEnrolledCourses();
            toast({ title: t('enrolled_success'), description: t('enrolled_success_desc') });
            router.push(`/courses/${courseId}`);
        } else if (result.status === 'pending' && result.nextAction) {
            const { type, config, triggerType } = result.nextAction;
            if (type === 'popup-display' && config?.popupId) {
                const popupData = await getPopupById(config.popupId);
                setActivePopup(popupData || null);
                setPopupCourseContext(courseId);
                setIsPopupOpen(true);
            } else if (type === 'quiz' && config?.quizId) {
                router.push(`/quiz/${config.quizId}?courseId=${courseId}&triggerType=${triggerType}`);
            } else if (type === 'book-appointment') {
                router.push(`/appointment/book?courseId=${courseId}&triggerType=${triggerType}&appointmentSettingId=${config.appointmentSettingId}`);
            } else {
                 throw new Error("Next action is defined but has no valid navigation target.");
            }
        } else {
            await enrollInCourse(user.uid, courseId);
            await fetchEnrolledCourses();
            router.push(`/courses/${courseId}`);
        }

    } catch (error: any) {
        console.error("Enrollment process failed:", error);
        toast({ variant: "destructive", title: t('enroll_failed'), description: error.message || t('enroll_failed_desc') });
    } finally {
        if (!activePopup) {
            setEnrolling(null);
        }
    }
  };

  const handleConfirmPopup = async () => {
    if (!user || !popupCourseContext) return;
    setIsPopupOpen(false);
    setActivePopup(null);
    await handleEnroll(popupCourseContext);
    setPopupCourseContext(null);
  };


  if (isLoading) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: type === 'enrolled' ? enrolledCourses.length || 3 : 3 }).map((_, i) => (
                <Card key={i} className="h-full flex flex-col">
                    <CardContent className="p-0 flex flex-col flex-grow">
                        <Skeleton className="aspect-video w-full" />
                        <div className="p-4 flex-grow space-y-2">
                            <Skeleton className="h-5 w-3/4" />
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-5/6" />
                        </div>
                    </CardContent>
                    <div className="p-4 pt-0">
                        <Skeleton className="h-9 w-full" />
                    </div>
                </Card>
            ))}
        </div>
    );
  }

  if (!coursesToDisplay || coursesToDisplay.length === 0) {
    return (
        <Card>
            <CardContent className="h-48 flex items-center justify-center text-center">
                <p className="text-muted-foreground">{t('no_courses_found_search')}</p>
            </CardContent>
        </Card>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {coursesToDisplay.map((course) => {
          if (type === 'discovery') {
            return (
              <DiscoveryCourseCard
                key={course.id}
                course={course as CourseWithRequirements}
                onEnroll={handleEnroll}
                isEnrolling={enrolling === course.id}
              />
            );
          }
          if (type === 'enrolled') {
            return <EnrolledCourseCard key={course.id} course={course as CourseWithProgress} />;
          }
          return null;
        })}
      </div>
      <PopupDisplayDialog
        open={isPopupOpen}
        onOpenChange={setIsPopupOpen}
        popup={activePopup}
        onConfirm={handleConfirmPopup}
        courseId={popupCourseContext}
      />
    </>
  );
}
