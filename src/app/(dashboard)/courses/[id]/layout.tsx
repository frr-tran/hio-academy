

'use client';

import { useState, useEffect, useCallback, createContext, useContext, ReactNode } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { getCourseById, Course, LessonProgress, getLessonProgressForCourse } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Lock, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getCourseFlowById } from '@/firebase/course-flows';

// --- Context Definition ---
interface CourseLessonContextType {
  course: Course | undefined;
  allProgress: Map<string, LessonProgress>;
  updateProgressState: (lessonIdentifier: string, progressUpdate: Partial<LessonProgress>) => void;
  isLoading: boolean;
  hasAccess: boolean;
}

export const CourseLessonContext = createContext<CourseLessonContextType | undefined>(undefined);

export const useCourseLessonContext = () => {
  const context = useContext(CourseLessonContext);
  if (!context) {
    throw new Error('useCourseLessonContext must be used within a CourseLayout');
  }
  return context;
};

// --- Layout Component ---
export default function CourseLayout({ children }: { children: ReactNode }) {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, role, loading: authLoading, enrolledCourseIds } = useAuth();
  const { toast } = useToast();
  const courseId = params.id as string;

  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [allProgress, setAllProgress] = useState<Map<string, LessonProgress>>(new Map());
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState(false);

  const fetchCourseAndProgress = useCallback(async () => {
    if (!user || !courseId) return;
    setLoading(true);
    try {
      const fetchedCourse = await getCourseById(courseId);
      if (!fetchedCourse) {
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Không tìm thấy khóa học.' });
        router.replace('/courses');
        return;
      }
      setCourse(fetchedCourse);
      
      const isEnrolled = enrolledCourseIds.has(courseId);
      let canAccess = role === 'admin' || role === 'teacher' || isEnrolled;
      
      const popupIdToShow = searchParams.get('showPopup');
      if (popupIdToShow) {
          canAccess = true;
      }

      // New logic: If the course is public but has before-enroll requirements,
      // an unenrolled user should NOT have access.
      else if (fetchedCourse.isPublic && !isEnrolled && role === 'user') {
          if (fetchedCourse.courseFlowId) {
              const flow = await getCourseFlowById(fetchedCourse.courseFlowId);
              const hasBeforeEnroll = flow?.triggerGroups.some(tg => tg.triggerType === 'before-enroll' && tg.actions.length > 0);
              if (hasBeforeEnroll) {
                  canAccess = false; // Block access
              } else {
                  canAccess = true; // Allow access if public and no requirements
              }
          } else {
              canAccess = true; // Allow access if public and no flow
          }
      }
      
      setHasAccess(canAccess);
      
      if(canAccess){
        const progressData = await getLessonProgressForCourse(user.uid, courseId);
        setAllProgress(progressData);
      }

    } catch (error) {
      console.error('Không thể tìm nạp dữ liệu khóa học và tiến độ:', error);
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể tải dữ liệu khóa học.' });
    } finally {
      setLoading(false);
    }
  }, [courseId, user, role, router, toast, enrolledCourseIds, searchParams]);

  useEffect(() => {
    if (!authLoading && user) {
      fetchCourseAndProgress();
    } else if (!authLoading && !user) {
        router.replace('/login');
    }
  }, [authLoading, user, fetchCourseAndProgress, router]);

  const updateProgressState = (lessonIdentifier: string, progressUpdate: Partial<LessonProgress>) => {
    setAllProgress(prev => {
      const updated = new Map(prev);
      const current = updated.get(lessonIdentifier) || { userId: user!.uid, courseId, lessonId: lessonIdentifier.split('_').pop()!, completed: false, updatedAt: new Date() };
      updated.set(lessonIdentifier, { ...current, ...progressUpdate, updatedAt: new Date() });
      return updated;
    });
  };

  const contextValue: CourseLessonContextType = {
    course,
    allProgress,
    updateProgressState,
    isLoading: loading || authLoading,
    hasAccess,
  };
  
  if (loading || authLoading) {
    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-48 w-full" />
        </div>
    );
  }
  
  if (!hasAccess) {
    return (
      <div className="text-center max-w-4xl mx-auto">
         <Card className="flex flex-col items-center justify-center p-8 text-center">
            <Lock className="w-16 h-16 text-primary mb-4" />
            <CardTitle className="text-2xl mb-2">Truy cập bị từ chối</CardTitle>
            <CardDescription className="mb-6">Bạn phải hoàn thành các yêu cầu đăng ký để xem nội dung khóa học này.</CardDescription>
            <Button onClick={() => router.push('/courses')}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Trở lại các khóa học
            </Button>
        </Card>
      </div>
    );
  }

  return (
    <CourseLessonContext.Provider value={contextValue}>
      {children}
    </CourseLessonContext.Provider>
  );
}
