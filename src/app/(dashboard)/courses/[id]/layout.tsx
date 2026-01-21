'use client';

import { useState, useEffect, useCallback, createContext, useContext, ReactNode } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { getCourseById, Course, LessonProgress, getLessonProgressForCourse } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Lock, ArrowLeft, Calendar, FileQuestion, PanelTopOpen, CheckCircle, Circle, ExternalLink, Loader2, CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getCourseFlowById } from '@/firebase/course-flows';
import { useTranslation } from '@/hooks/use-translation';
import { checkAppointmentStatus, getAppointmentForCourse } from '@/firebase/appointments';
import { getAllAppointmentSettings, AppointmentSetting } from '@/firebase/appointment-settings';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { getSubmissionStatus, getSubmissionTemplateById, SubmissionTemplate, getAllSubmissionTemplates, checkAndEnrollUserAfterSubmission } from '@/firebase/submissions';
import { Popup, getPopupById } from '@/firebase/popups';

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

// --- New Component for Requirement Display ---
function CourseRequirementsGate({ course }: { course: Course }) {
    const { t, language } = useTranslation();
    const { user } = useAuth();
    const router = useRouter();
    const [actionStatuses, setActionStatuses] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [availableAppointmentSettings, setAvailableAppointmentSettings] = useState<AppointmentSetting[]>([]);
    const [availableSubmissionTemplates, setAvailableSubmissionTemplates] = useState<SubmissionTemplate[]>([]);


    useEffect(() => {
        if (!user || !course.enrollmentRequirements) {
            setIsLoading(false);
            return;
        }

        const fetchStatuses = async () => {
            setIsLoading(true);
            const beforeEnrollActions = course.enrollmentRequirements.find(req => req.triggerType === 'before-enroll')?.actions || [];
            
            // Fetch all settings and templates at once to avoid multiple reads inside the loop
            const [appointmentSettings, submissionTemplates] = await Promise.all([
                getAllAppointmentSettings(),
                getAllSubmissionTemplates()
            ]);
            setAvailableAppointmentSettings(appointmentSettings);
            setAvailableSubmissionTemplates(submissionTemplates);

            const statuses = await Promise.all(
                beforeEnrollActions.map(async (action: any) => {
                    let status: string = 'not-started';
                    let link = '#';

                    if (action.type === 'book-appointment' && action.config?.appointmentSettingId) {
                        const appointment = await getAppointmentForCourse(user.uid, course.id, 'before-enroll', action.config.appointmentSettingId);
                        if (appointment) {
                             if (appointment.callStatus === 'passed') {
                                status = 'passed';
                            } else {
                                status = appointment.status;
                            }
                        }
                        link = `/appointment/book?courseId=${course.id}&triggerType=before-enroll&appointmentSettingId=${action.config.appointmentSettingId}`;
                    } else if (action.type === 'submit-work' && action.config?.submissionTemplateId) {
                        const submissionStatus = await getSubmissionStatus(user.uid, course.id, action.config.submissionTemplateId);
                        if(submissionStatus) {
                            status = submissionStatus;
                        }
                        link = `/submission?courseId=${course.id}&templateId=${action.config.submissionTemplateId}&triggerType=before-enroll`;
                    }
                    return { ...action, status, link };
                })
            );
            setActionStatuses(statuses);
            setIsLoading(false);
        };

        fetchStatuses();
    }, [user, course]);

    const getRequirementText = (action: any) => {
        switch (action.type) {
            case 'book-appointment':
                 const setting = availableAppointmentSettings.find(s => s.id === action.config?.appointmentSettingId);
                 const settingName = setting ? (typeof setting.name === 'object' ? setting.name[language] || setting.name.vi : setting.name) : '';
                return settingName ? `${t('req_dialog_complete_consultation')}: ${settingName}`: t('req_dialog_complete_consultation');
            case 'submit-work': 
                const template = availableSubmissionTemplates.find(t => t.id === action.config?.submissionTemplateId);
                const templateName = template ? (typeof template.title === 'object' ? template.title[language] || template.title.vi : template.title) : '';
                return templateName ? `${t('req_dialog_complete_submission')}: ${templateName}` : t('req_dialog_complete_submission');
            case 'popup-display': return t('req_dialog_view_popup');
            default: return t('req_dialog_complete_requirement');
        }
    };

    const getRequirementIcon = (actionType: string) => {
        switch (actionType) {
            case 'book-appointment': return <CalendarDays className="h-5 w-5 text-primary" />;
            case 'submit-work': return <FileQuestion className="h-5 w-5 text-primary" />;
            case 'popup-display': return <PanelTopOpen className="h-5 w-5 text-primary" />;
            default: return <CheckCircle className="h-5 w-5 text-primary" />;
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'passed':
            case 'auto-passed': 
            case 'approved':
                return <Badge>{t('req_dialog_status_passed')}</Badge>;
            case 'pending': 
                return <Badge variant="secondary">{t('req_dialog_status_pending')}</Badge>;
            case 'rejected':
            case 'failed': 
                return <Badge variant="destructive">{t('req_dialog_status_failed')}</Badge>;
            default: 
                return <Badge variant="outline">{t('req_dialog_status_not_started')}</Badge>;
        }
    };
    
    const nextPendingAction = actionStatuses.find(action => !['passed', 'approved', 'auto-passed'].includes(action.status));


    return (
        <div className="text-center max-w-4xl mx-auto">
            <Card className="p-8 text-center">
                <Lock className="w-16 h-16 text-primary mb-4 mx-auto" />
                <CardTitle className="text-2xl mb-2">{t('access_denied')}</CardTitle>
                <CardDescription className="mb-6">Bạn phải hoàn thành các yêu cầu đăng ký để xem nội dung khóa học này.</CardDescription>
                
                {isLoading ? (
                    <div className="flex justify-center"><Loader2 className="animate-spin" /></div>
                ) : (
                    <div className="space-y-4 my-6 text-left">
                        {actionStatuses.map((action, index) => (
                             <div key={index} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-sm p-3 rounded-md border bg-muted/50">
                                <div className="flex items-center gap-3">
                                    {['passed', 'approved', 'auto-passed'].includes(action.status) ? <CheckCircle className="h-5 w-5 text-green-500" /> : <Circle className="h-5 w-5 text-muted-foreground" />}
                                    <div className="flex items-center gap-2">
                                        {getRequirementIcon(action.type)}
                                        <span className="font-medium">{getRequirementText(action)}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 self-end sm:self-center">
                                    {getStatusBadge(action.status)}
                                    <Button size="icon" variant="ghost" asChild>
                                        <Link href={action.link}>
                                            <ExternalLink className="h-4 w-4" />
                                        </Link>
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <div className="flex justify-center gap-4">
                    <Button onClick={() => router.push('/courses')} variant="outline">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Trở lại các khóa học
                    </Button>
                    {nextPendingAction && (
                        <Button asChild>
                            <Link href={nextPendingAction.link}>
                                Hoàn thành yêu cầu
                                <ArrowLeft className="ml-2 h-4 w-4 transform rotate-180" />
                            </Link>
                        </Button>
                    )}
                </div>
            </Card>
        </div>
    );
}

// --- Layout Component ---
export default function CourseLayout({ children }: { children: ReactNode }) {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, role, loading: authLoading, enrolledCourseIds, fetchEnrolledCourses } = useAuth();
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

        const isAlreadyEnrolled = enrolledCourseIds.has(courseId);
        let canAccess = role === 'admin' || role === 'teacher' || isAlreadyEnrolled;
        let enrollmentRequirements = null;
        
        const popupIdToShow = searchParams.get('showPopup');
        if (popupIdToShow) {
            canAccess = true;
        }

        // Logic to check before-enroll requirements
        else if (fetchedCourse.courseFlowId && !isAlreadyEnrolled) {
            const flowResult = await checkAndEnrollUserAfterSubmission(user.uid, courseId);
            
            if (flowResult.data.status === 'enrolled') {
                canAccess = true;
                // Refresh enrolled courses in AuthContext to reflect the new enrollment
                await fetchEnrolledCourses();
            } else if (flowResult.data.status === 'already-enrolled') {
                canAccess = true;
            } else if (flowResult.data.status === 'pending') {
                canAccess = false;
                const flowDef = await getCourseFlowById(fetchedCourse.courseFlowId);
                enrollmentRequirements = flowDef?.triggerGroups || null;
            } else {
                 canAccess = true; // No flow or no pending actions
            }
        }
        
        setCourse({ ...fetchedCourse, enrollmentRequirements } as any);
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
  }, [courseId, user, role, router, toast, enrolledCourseIds, searchParams, fetchEnrolledCourses]);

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
  
  if (isLoading || authLoading || !user) {
    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-48 w-full" />
        </div>
    );
  }
  
  if (!hasAccess && course) {
    return <CourseRequirementsGate course={course} />;
  }

  if (!hasAccess && !course) {
    return (
        <div className="text-center max-w-4xl mx-auto">
            <p>Đang tải...</p>
        </div>
    )
  }

  return (
    <CourseLessonContext.Provider value={contextValue}>
      {children}
    </CourseLessonContext.Provider>
  );
}
