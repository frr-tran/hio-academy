'use client';

import { useMemo, useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { withdrawFromCourse } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, ArrowLeft, Lock, LogOut, CheckCircle, Circle, ChevronRight, Award, PlayCircle, Users, ListOrdered, FileQuestion, CalendarDays, PanelTopOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
  } from "@/components/ui/alert-dialog"
import { cn, slugify } from '@/lib/utils';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { StarIcon } from '@/components/icons/star-icon';
import { CourseRatingsDialog } from '@/components/course/course-ratings';
import { CommentsSection } from '@/components/course/comments-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCourseLessonContext } from './layout'; // Import the shared context
import type { Course, Module } from '@/firebase/courses';
import { getCourseFlowById } from '@/firebase/course-flows';
import { getSubmissionStatus, getSubmissionTemplateById, SubmissionTemplate, getAllSubmissionTemplates } from '@/firebase/submissions';
import { checkAppointmentStatus, getAppointmentForCourse } from '@/firebase/appointments';
import { getAppointmentSettingById, getAllAppointmentSettings, AppointmentSetting } from '@/firebase/appointment-settings';
import { PopupDisplayDialog } from '@/components/user/course-carousel';
import { getPopupById, Popup } from '@/firebase/popups';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';


export default function CourseViewerPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, role, loading: authLoading, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  
  // Use data from the shared context provided by the layout
  const { course, allProgress: progress, isLoading, hasAccess } = useCourseLessonContext();

  const id = course?.id || '';

  // State specific to this page
  const [userRating, setUserRating] = useState<number | null>(null);
  const [allRatings, setAllRatings] = useState<any[]>([]); // Simplified for this refactor
  const [ratingDetails, setRatingDetails] = useState({ averageRating: 0, ratingCount: 0});
  const [enrollmentCount, setEnrollmentCount] = useState(0);
  const [isRatingsListOpen, setRatingsListOpen] = useState(false);
  const [afterLearningActions, setAfterLearningActions] = useState<any[]>([]);
  const [afterCertificationActions, setAfterCertificationActions] = useState<any[]>([]);
  const [completedActions, setCompletedActions] = useState<Set<string>>(new Set());
  const [checkingFlowStatus, setCheckingFlowStatus] = useState(true);
  const [availableTemplates, setAvailableTemplates] = useState<SubmissionTemplate[]>([]);


  // New state for handling URL-triggered popups
  const [activePopup, setActivePopup] = useState<Popup | null>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [popupCourseContext, setPopupCourseContext] = useState<string | null>(null);

  // This effect handles the popup logic triggered by URL query parameters
  useEffect(() => {
    const popupIdToShow = searchParams.get('showPopup');
    if (popupIdToShow && course && user) {
        const fetchAndShowPopup = async () => {
            const popupData = await getPopupById(popupIdToShow);
            if (popupData) {
                setActivePopup(popupData);
                setPopupCourseContext(course.id);
                setIsPopupOpen(true);
            } else {
                toast({ variant: 'destructive', title: "Popup not found" });
            }
        };
        fetchAndShowPopup();
    }
  }, [searchParams, course, user, toast]);

  const handleConfirmPopup = async () => {
      if (!user || !course || !activePopup) return;
      
      setIsPopupOpen(false);
      setActivePopup(null);
  };


  
  // This part can be simplified as well, but for now we keep it to avoid breaking things.
  // Ideally, ratings and enrollment counts would also be in the context if needed frequently.
  useMemo(() => {
      setRatingDetails({ averageRating: course?.averageRating ?? 0, ratingCount: course?.ratingCount ?? 0 });
      setEnrollmentCount(course?.enrollmentCount ?? 0);
  }, [course]);

    useEffect(() => {
        async function checkFlowStatus() {
            if (!user || !course || !course.courseFlowId) {
                setCheckingFlowStatus(false);
                return;
            };
            
            setCheckingFlowStatus(true);
            const { firestore } = initializeFirebase();
            const flow = await getCourseFlowById(course.courseFlowId);
            const afterLearningTrigger = flow?.triggerGroups.find(tg => tg.triggerType === 'after-learning');
            
            if (afterLearningTrigger && afterLearningTrigger.actions.length > 0) {
                const flowSubmissionSnap = await getDoc(doc(firestore, 'courses', course.id, 'flowSubmissions', user.uid));
                const flowSubmissionData = flowSubmissionSnap.data();

                const actionsWithStatus = afterLearningTrigger.actions.map(action => {
                    const actionStatusInDoc = flowSubmissionData?.triggerGroups
                        ?.find((g: any) => g.triggerType === 'after-learning')
                        ?.actions?.find((a: any) => 
                            (a.config?.submissionTemplateId && a.config.submissionTemplateId === action.config.submissionTemplateId) ||
                            (a.config?.appointmentSettingId && a.config.appointmentSettingId === action.config.appointmentSettingId) ||
                            (a.config?.popupId && a.config.popupId === action.config.popupId)
                        )?.status;
                    return { ...action, status: actionStatusInDoc || 'not-started' };
                });
                setAfterLearningActions(actionsWithStatus);

                const newCompletedActions = new Set<string>();
                actionsWithStatus.forEach(action => {
                    if (['passed', 'approved', 'auto-passed'].includes(action.status)) {
                        const actionIdentifier = action.config?.submissionTemplateId || action.config?.appointmentSettingId || action.config?.popupId;
                        if (actionIdentifier) newCompletedActions.add(actionIdentifier);
                    }
                });
                setCompletedActions(newCompletedActions);
            } else {
                 setAfterLearningActions([]);
            }
            
            const afterCertTrigger = flow?.triggerGroups.find(tg => tg.triggerType === 'after-certification');
            if (afterCertTrigger && afterCertTrigger.actions.length > 0) {
                setAfterCertificationActions(afterCertTrigger.actions);
            } else {
                setAfterCertificationActions([]);
            }


            setCheckingFlowStatus(false);
        }
        checkFlowStatus();
  }, [user, course]);

  const handleWithdraw = async () => {
    if (!user || !id) return;
    try {
        await withdrawFromCourse(user.uid, id);
        toast({
            title: t('withdrawn_success'),
            description: t('withdrawn_success_desc'),
        });
        router.push('/courses');
    } catch (error) {
        console.error("Rút lui thất bại:", error);
        toast({
            variant: "destructive",
            title: t('withdraw_failed'),
            description: t('withdraw_failed_desc'),
        });
    }
  };

  const getLevelVariant = (level: Course['level']) => {
    switch(level) {
        case 'beginner': return 'secondary';
        case 'intermediate': return 'default';
        case 'advanced': return 'destructive';
        default: return 'outline';
    }
  }

  const renderModuleIcon = (type: Module['type']) => {
    switch (type) {
      case 'text':
        return <Type className="h-5 w-5 mr-3 text-primary" />;
      case 'videoUrl':
        return <LinkIcon className="h-5 w-5 mr-3 text-primary" />;
      case 'videoUpload':
        return <VideoIcon className="h-5 w-5 mr-3 text-primary" />;
      case 'file':
        return <FileIcon className="h-5 w-5 mr-3 text-primary" />;
      default:
        return null;
    }
  }
  
  const { completedModules, totalModules, progressPercentage } = useMemo(() => {
    if (!course) return { completedModules: 0, totalModules: 0, progressPercentage: 0 };
    const total = course.modules.length;
    if (total === 0) {
      return { completedModules: 0, totalModules: 0, progressPercentage: 100 };
    }
    const completed = course.modules.filter(module => {
      const titleVi = (typeof module.title === 'object' ? (module.title as any).vi : module.title) || '';
      const lessonId = `${course.id}_${slugify(titleVi)}`;
      return progress.get(lessonId)?.completed;
    }).length;
    return {
      completedModules: completed,
      totalModules: total,
      progressPercentage: (completed / total) * 100,
    };
  }, [course, progress]);

  const nextLessonData = useMemo(() => {
    if (!course || !course.modules || course.modules.length === 0) {
      return { slug: null, isCompleted: false };
    }
  
    const firstUncompletedModule = course.modules.find(module => {
      const titleVi = (typeof module.title === 'object' ? (module.title as any).vi : module.title) || '';
      const lessonId = `${course.id}_${slugify(titleVi)}`;
      return !progress.get(lessonId)?.completed;
    });
  
    if (firstUncompletedModule) {
      const titleVi = (typeof firstUncompletedModule.title === 'object' ? (firstUncompletedModule.title as any).vi : firstUncompletedModule.title) || '';
      return { slug: slugify(titleVi), isCompleted: false };
    }
  
    const firstModuleTitleVi = (typeof course.modules[0].title === 'object' ? (course.modules[0].title as any).vi : course.modules[0].title) || '';
    return { slug: slugify(firstModuleTitleVi), isCompleted: true };
  }, [progress, course]);

  const displayTitle = course ? (typeof course.title === 'object' ? course.title[language] : course.title) : '';
  const displayDescription = course ? (typeof course.description === 'object' ? course.description[language] : course.description) : '';

  const isCourseCompleted = progressPercentage >= 100;

  const AfterCertificationActions = () => {
    const [actionDetails, setActionDetails] = useState<Record<string, string>>({});
  
    useEffect(() => {
      const fetchDetails = async () => {
        const details: Record<string, string> = {};
        for (const action of afterCertificationActions) {
           if (action.type === 'popup-display' && action.config?.popupId) {
            const popup = await getPopupById(action.config.popupId);
             if (popup) {
              details[action.config.popupId] = typeof popup.title === 'string' ? popup.title : (popup.title[language] || popup.title.vi);
            }
          }
        }
        setActionDetails(details);
      };
      if (afterCertificationActions.length > 0) {
        fetchDetails();
      }
    }, [afterCertificationActions, language]);
  
    if (!isCourseCompleted || afterCertificationActions.length === 0) return null;
  
    const getActionText = (action: any) => {
      if (action.type === 'popup-display') return t('req_dialog_view_popup');
      return 'View Action';
    };
    
    const getActionIcon = (type: string) => {
        if (type === 'popup-display') return <PanelTopOpen className="mr-2 h-4 w-4" />;
        return <ChevronRight className="mr-2 h-4 w-4" />;
    }
     
    const getActionLink = (action: any) => {
        if (action.type === 'popup-display') return `/courses/${id}?showPopup=${action.config.popupId}`;
        return '#';
    }

    return (
        <div className="mt-6 p-4 bg-blue-100 dark:bg-blue-900/50 border border-blue-200 dark:border-blue-800 rounded-lg">
            <h4 className="font-bold text-blue-800 dark:text-blue-200">{t('req_dialog_step_after_cert')}</h4>
            <p className="text-sm text-blue-700 dark:text-blue-300 mb-4">Các bước tiếp theo bạn có thể thực hiện.</p>
            <div className="space-y-2">
                {afterCertificationActions.map((action, index) => {
                    const actionIdentifier = action.config?.popupId;
                    return (
                        <div key={index} className="flex items-center justify-between p-2 rounded-md bg-background">
                            <div className="flex items-center gap-2">
                                {getActionIcon(action.type)}
                                <span className="font-medium text-sm">{actionDetails[actionIdentifier] || getActionText(action)}</span>
                            </div>
                            <Button size="sm" variant="outline" asChild>
                                <Link href={getActionLink(action)}>
                                    {getActionText(action)}
                                    <ArrowLeft className="ml-2 h-4 w-4 transform rotate-180" />
                                </Link>
                            </Button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
  }

  const CompletionAction = () => {
    const [actionDetails, setActionDetails] = useState<Record<string, string>>({});
  
    useEffect(() => {
      const fetchDetails = async () => {
        const details: Record<string, string> = {};
        for (const action of afterLearningActions) {
          if (action.type === 'submit-work' && action.config?.submissionTemplateId) {
            const template = await getSubmissionTemplateById(action.config.submissionTemplateId);
            if (template) {
              details[action.config.submissionTemplateId] = typeof template.title === 'string' ? template.title : (template.title[language] || template.title.vi);
            }
          } else if (action.type === 'book-appointment' && action.config?.appointmentSettingId) {
            const setting = await getAppointmentSettingById(action.config.appointmentSettingId);
            if (setting) {
              details[action.config.appointmentSettingId] = typeof setting.name === 'string' ? setting.name : (setting.name[language] || setting.name.vi);
            }
          } else if (action.type === 'popup-display' && action.config?.popupId) {
            const popup = await getPopupById(action.config.popupId);
             if (popup) {
              details[action.config.popupId] = typeof popup.title === 'string' ? popup.title : (popup.title[language] || popup.title.vi);
            }
          }
        }
        setActionDetails(details);
      };
  
      if (afterLearningActions.length > 0) {
        fetchDetails();
      }
    }, [afterLearningActions, language]);
  
    if (!isCourseCompleted) return null;
    if (checkingFlowStatus) {
        return <Skeleton className="h-24 w-full my-6" />
    }
  
    const getActionText = (action: any) => {
      if (action.type === 'book-appointment') return t('appointment_book_title');
      if (action.type === 'submit-work') return t('req_dialog_complete_submission');
      if (action.type === 'popup-display') return t('req_dialog_view_popup');
      return 'Complete Action';
    };
    
    const getActionIcon = (type: string) => {
        if (type === 'book-appointment') return <CalendarDays className="mr-2 h-4 w-4" />;
        if (type === 'submit-work') return <FileQuestion className="mr-2 h-4 w-4" />;
        if (type === 'popup-display') return <PanelTopOpen className="mr-2 h-4 w-4" />;
        return <ChevronRight className="mr-2 h-4 w-4" />;
    }
     
    const getActionLink = (action: any) => {
       if (action.type === 'submit-work' && action.config?.submissionTemplateId) {
           return `/submission?courseId=${id}&templateId=${action.config.submissionTemplateId}&triggerType=${action.triggerType || 'after-learning'}`;
       }
        if (action.type === 'book-appointment') return `/appointment/book?courseId=${id}&triggerType=${action.triggerType || 'after-learning'}&appointmentSettingId=${action.config.appointmentSettingId}`;
        if (action.type === 'popup-display') return `/courses/${id}?showPopup=${action.config.popupId}`;
        return '#';
    }

    const hasAfterLearningActions = afterLearningActions.length > 0;
    const allAfterLearningActionsCompleted = hasAfterLearningActions && afterLearningActions.every(action => {
        return ['passed', 'approved', 'auto-passed'].includes(action.status);
    });

    return (
        <div className="my-6 space-y-6">
            
            {hasAfterLearningActions && !allAfterLearningActionsCompleted ? (
                <div className="p-4 bg-secondary/10 dark:bg-secondary/20 border border-secondary/30 rounded-lg">
                    <h4 className="font-bold text-secondary">{t('req_dialog_step_complete')}</h4>
                    <p className="text-sm text-secondary/90 mb-4">{t('must_complete_100_to_get_certificate')}</p>
                    <div className="space-y-2">
                        {afterLearningActions.map((action, index) => {
                             const actionIdentifier = action.config?.submissionTemplateId || action.config?.appointmentSettingId || action.config.popupId;
                             const isActionCompleted = ['passed', 'approved', 'auto-passed'].includes(action.status);
                             const isButtonDisabled = false; // Simplified for now
                             
                            return (
                                <div key={index} className="flex items-center justify-between p-2 rounded-md bg-background">
                                    <div className="flex items-center gap-2">
                                         {isActionCompleted ? (
                                            <CheckCircle className="h-5 w-5 text-green-500" />
                                         ) : (
                                            <Circle className="h-5 w-5 text-muted-foreground" />
                                         )}
                                        <span className={cn("font-medium", isActionCompleted && "line-through text-muted-foreground")}>
                                            {getActionText(action)}: <span className="font-normal italic">{actionDetails[actionIdentifier] || '...'}</span>
                                        </span>
                                    </div>
                                    {!isActionCompleted && (
                                        <Button asChild size="sm" variant="secondary" disabled={isButtonDisabled}>
                                            <Link href={getActionLink(action)}>
                                                {getActionIcon(action.type)}
                                                {getActionText(action)}
                                            </Link>
                                        </Button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <div className="p-4 bg-green-100 dark:bg-green-900/50 border border-green-200 dark:border-green-800 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center">
                        <Award className="h-8 w-8 text-green-600 dark:text-green-400 mr-4" />
                        <div>
                            <h4 className="font-bold text-green-800 dark:text-green-200">{t('congratulations')}</h4>
                            <p className="text-sm text-green-700 dark:text-green-300">{t('course_complete')}</p>
                        </div>
                    </div>
                    <Button asChild className="bg-green-600 hover:bg-green-700 text-white flex-shrink-0">
                        <Link href={`/courses/${id.replace(/\.+$/, '')}/certificate`}>
                            <Award className="mr-2 h-4 w-4" />
                            {t('get_your_certificate')}
                        </Link>
                    </Button>
                </div>
            )}
             <AfterCertificationActions />
        </div>
    );
  };
  
  
  if (isLoading || authLoading) {
    return (
        <div className="space-y-6 max-w-4xl mx-auto">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-48 w-full" />
            <div className="space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
            </div>
        </div>
    );
  }

  if (!course) {
    return (
        <div className="text-center">
          <p>{t('course_not_found')}</p>
          <Button onClick={() => router.push('/courses')} className="mt-4">
              {t('back_to_courses')}
          </Button>
        </div>
      );
  }
  
  // hasAccess is now derived from context, no need for its own `if` block here
  
  return (
    <>
    <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-4">
            <Button variant="ghost" onClick={() => router.push('/courses')}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('back_to_courses')}
            </Button>
            
            {hasAccess && role ==='user' && (
              <AlertDialog>
                  <AlertDialogTrigger asChild>
                      <Button variant="destructive">
                          <LogOut className="mr-2 h-4 w-4" /> {t('withdraw')}
                      </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                      <AlertDialogHeader>
                      <AlertDialogTitle>{t('are_you_sure_withdraw')}</AlertDialogTitle>
                      <AlertDialogDescription>
                          {t('withdraw_description')}
                      </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                      <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                      <AlertDialogAction
                          onClick={handleWithdraw}
                          className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                      >
                          {t('confirm_withdraw')}
                      </AlertDialogAction>
                      </AlertDialogFooter>
                  </AlertDialogContent>
              </AlertDialog>
            )}
        </div>

        <Card className="overflow-hidden">
            {course.videoUrl && (
                <div className="aspect-video w-full bg-black">
                    <video controls src={course.videoUrl} className="w-full h-full object-contain">
                        {t('video_not_supported')}
                    </video>
                </div>
            )}
            <CardHeader>
                <div className="flex items-center gap-2 mb-1">
                    <Badge variant={getLevelVariant(course.level)}>{t(`${course.level}_level`)}</Badge>
                </div>
                <CardTitle className="text-3xl font-bold font-headline">{displayTitle}</CardTitle>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-muted-foreground">
                    <button onClick={() => setRatingsListOpen(true)} className="flex items-center gap-1.5 hover:text-primary">
                        <span className="font-bold text-base text-yellow-500">{ratingDetails.averageRating?.toFixed(1) ?? t('new_rating')}</span>
                        <div className="flex items-center gap-0.5">
                        {[...Array(5)].map((_, i) => (
                            <StarIcon key={i} className={cn('w-4 h-4', i < Math.round(ratingDetails.averageRating) ? 'text-yellow-400 fill-current' : 'text-gray-300')} />
                        ))}
                        </div>
                        <span className="ml-1">({ratingDetails.ratingCount ?? 0} {t('reviews')})</span>
                    </button>
                    <span className="flex items-center gap-1.5"><Users className="w-4 h-4" /> {enrollmentCount} {t('students')}</span>
                    <span className="flex items-center gap-1.5"><ListOrdered className="w-4 h-4" /> {course.modules.length} {t('modules')}</span>
                </div>
            </CardHeader>
            <CardContent>
                <Tabs defaultValue="description" className="w-full">
                    <TabsList>
                        <TabsTrigger value="description">{t('description')}</TabsTrigger>
                        <TabsTrigger value="lessons">{t('lessons')}</TabsTrigger>
                        <TabsTrigger value="reviews">{t('reviews')}</TabsTrigger>
                    </TabsList>
                    <TabsContent value="description" className="pt-6">
                        <div
                            className="prose dark:prose-invert max-w-none"
                            dangerouslySetInnerHTML={{ __html: displayDescription }}
                        />

                        <div className="my-6 space-y-4">
                            <div className="flex justify-between items-center text-sm text-muted-foreground">
                                <span>{t('course_progress')}</span>
                                <span>{t('modules_completed', {completed: completedModules, total: totalModules})}</span>
                            </div>
                            <Progress value={progressPercentage} className="w-full" />
                            {nextLessonData.slug && (
                                <div className="flex justify-center">
                                    <Button asChild>
                                        <Link href={`/courses/${id}/lessons/${nextLessonData.slug}`}>
                                            <PlayCircle className="mr-2 h-5 w-5" />
                                            {progressPercentage > 0 ? (nextLessonData.isCompleted ? t('review_course') : t('continue_lesson')) : t('start_lesson')}
                                        </Link>
                                    </Button>
                                </div>
                            )}
                        </div>

                        <CompletionAction />
                        
                    </TabsContent>
                    <TabsContent value="lessons" className="pt-6">
                        <div className="border rounded-md">
                            <ul className="divide-y">
                                {course.modules.map((module, index) => {
                                    const title = typeof module.title === 'object' ? module.title[language] : module.title;
                                    const titleVi = (typeof module.title === 'object' ? (module.title as any).vi : module.title) || '';
                                    const lessonSlug = slugify(titleVi);
                                    const lessonId = `${course.id}_${lessonSlug}`;
                                    const isCompleted = progress.get(lessonId)?.completed || false;
                                    return (
                                        <li key={index} className="transition-colors hover:bg-muted/50">
                                            <Link href={`/courses/${course.id}/lessons/${lessonSlug}`} className="flex items-center p-4">
                                                {isCompleted ? <CheckCircle className="h-5 w-5 mr-4 text-green-500" /> : <Circle className="h-5 w-5 mr-4 text-muted-foreground" />}
                                                <div className="flex-1">
                                                    <div className="flex items-center">
                                                        {renderModuleIcon(module.type)}
                                                        <span className={cn('font-medium text-sm', isCompleted ? 'text-muted-foreground' : '')}>
                                                            {t('module')} {index + 1}: {title}
                                                        </span>
                                                    </div>
                                                </div>
                                                <ChevronRight className="h-5 w-5 text-muted-foreground" />
                                            </Link>
                                        </li>
                                    )
                                })}
                            </ul>
                        </div>
                    </TabsContent>
                    <TabsContent value="reviews" className="pt-6">
                        <CommentsSection courseId={id} />
                    </TabsContent>
                </Tabs>
            </CardContent>
        </Card>
    </div>
    <CourseRatingsDialog
        isOpen={isRatingsListOpen}
        onOpenChange={setRatingsListOpen}
        ratings={allRatings}
        courseTitle={displayTitle}
      />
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
