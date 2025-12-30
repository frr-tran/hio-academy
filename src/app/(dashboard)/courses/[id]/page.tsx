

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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useCourseLessonContext } from './layout'; // Import the shared context
import type { Course, Module } from '@/firebase/courses';
import { getCourseFlowById } from '@/firebase/course-flows';
import { getSubmissionStatus } from '@/firebase/submissions';
import { checkAppointmentStatus } from '@/firebase/appointments';
import { checkAndEnrollUserAfterSubmission } from '@/firebase/quizzes';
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
  const [completedActions, setCompletedActions] = useState<Set<string>>(new Set());
  const [checkingFlowStatus, setCheckingFlowStatus] = useState(true);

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
      
      const { firestore } = initializeFirebase();
      const flowSubmissionRef = doc(firestore, `courses/${course.id}/flowSubmissions/${user.uid}`);
      
      try {
          const result = await checkAndEnrollUserAfterSubmission(user.uid, course.id);
          setIsPopupOpen(false);
          setActivePopup(null);
          
          if (result.status === 'enrolled') {
              await fetchEnrolledCourses();
              router.push(`/courses/${course.id}`);
          } else if (result.status === 'pending' && result.nextAction) {
              const { type, config } = result.nextAction;
              let nextPath = '#';
              if (type === 'quiz' && config?.quizId) {
                  nextPath = `/quiz/${config.quizId}?courseId=${course.id}`;
              } else if (type === 'book-appointment') {
                  nextPath = `/appointment/book?courseId=${course.id}`;
              }
              router.push(nextPath);
          }
      } catch (error) {
          console.error("Error marking popup as passed:", error);
          toast({ variant: 'destructive', title: "Error", description: "Could not save your action."});
      }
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
                setAfterLearningActions(afterLearningTrigger.actions);

                const newCompletedActions = new Set<string>();
                const flowSubmissionSnap = await getDoc(doc(firestore, `courses/${course.id}/flowSubmissions/${user.uid}`));
                const flowSubmissionData = flowSubmissionSnap.data();

                for (const action of afterLearningTrigger.actions) {
                    let isActionCompleted = false;
                    if (action.type === 'quiz' && action.config?.quizId) {
                        const submissionStatus = await getSubmissionStatus(user.uid, action.config.quizId);
                        if (submissionStatus === 'approved' || submissionStatus === 'auto-passed') {
                            isActionCompleted = true;
                        }
                    } else if (action.type === 'book-appointment') {
                        const appointmentStatus = await checkAppointmentStatus(user.uid, course.id, 'after-learning');
                        if (appointmentStatus === 'passed') {
                            isActionCompleted = true;
                        }
                    }
                    if(isActionCompleted) {
                         newCompletedActions.add(action.config.quizId || 'book-appointment');
                    }
                }
                setCompletedActions(newCompletedActions);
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

  const hasLegacyQuiz = course?.quiz && course.quiz.length > 0;
  const isCourseCompleted = progressPercentage >= 100;
  
  const isLegacyQuizPassed = useMemo(() => {
    if (!hasLegacyQuiz || !course) return false;
    const quizProgress = progress.get(`${course.id}_final_quiz`);
    return !!quizProgress && !!quizProgress.quizScore && quizProgress.quizScore >= 80;
  }, [progress, course, hasLegacyQuiz]);


  const CompletionAction = () => {
    if (!isCourseCompleted) return null;
    if (checkingFlowStatus) {
        return <Skeleton className="h-24 w-full my-6" />
    }

    if (afterLearningActions.length > 0) {
        const allFlowActionsCompleted = afterLearningActions.every(action => {
            if (action.type === 'quiz') {
                return completedActions.has(action.config.quizId);
            }
            if (action.type === 'book-appointment') {
                return completedActions.has('book-appointment');
            }
            return false;
        });

        if (allFlowActionsCompleted) {
            // All after-learning actions are done, show certificate button
            return (
                 <div className="my-6 p-4 bg-green-100 dark:bg-green-900/50 border border-green-200 dark:border-green-800 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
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
            );
        }

        // Not all actions are done, show the list of actions
        return (
            <div className="my-6 p-4 bg-secondary/10 dark:bg-secondary/20 border border-secondary/30 rounded-lg">
                <h4 className="font-bold text-secondary">{t('req_dialog_step_complete')}</h4>
                <p className="text-sm text-secondary/90 mb-4">{t('must_complete_100_to_get_certificate')}</p>
                <div className="space-y-2">
                    {afterLearningActions.map((action, index) => {
                         const actionIdentifier = action.config.quizId || 'book-appointment';
                         const isActionCompleted = completedActions.has(actionIdentifier);
                         const getActionIcon = (type: string) => {
                             if (type === 'quiz') return <FileQuestion className="mr-2 h-4 w-4" />;
                             if (type === 'book-appointment') return <CalendarDays className="mr-2 h-4 w-4" />;
                             return <ChevronRight className="mr-2 h-4 w-4" />;
                         }
                         const getActionText = (action: any) => {
                             if (action.type === 'quiz') return t('start_final_quiz');
                             if (action.type === 'book-appointment') return t('appointment_book_title');
                             return 'Complete Action';
                         }
                         const getActionLink = (action: any) => {
                             if (action.type === 'quiz') return `/quiz/${action.config.quizId}?courseId=${id}`;
                             if (action.type === 'book-appointment') return `/appointment/book?courseId=${id}&triggerType=after-learning`;
                             return '#';
                         }
                         
                        return (
                            <div key={index} className="flex items-center justify-between p-2 rounded-md bg-background">
                                <div className="flex items-center gap-2">
                                     {isActionCompleted ? (
                                        <CheckCircle className="h-5 w-5 text-green-500" />
                                     ) : (
                                        <Circle className="h-5 w-5 text-muted-foreground" />
                                     )}
                                    <span className={cn("font-medium", isActionCompleted && "line-through text-muted-foreground")}>
                                        {getActionText(action)}
                                    </span>
                                </div>
                                {!isActionCompleted && (
                                    <Button asChild size="sm" variant="secondary">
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
        );
    }
    
    // Case 2: Course has a legacy quiz that is not yet passed
    if (hasLegacyQuiz && !isLegacyQuizPassed) {
        return (
            <div className="my-6 p-4 bg-secondary/10 dark:bg-secondary/20 border border-secondary/30 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center">
                    <FileQuestion className="h-8 w-8 text-secondary mr-4" />
                    <div>
                        <h4 className="font-bold text-secondary">{t('congratulations')}</h4>
                        <p className="text-sm text-secondary/90">{t('quiz_next_step')}</p>
                    </div>
                </div>
                <Button asChild variant="secondary" className="flex-shrink-0 transition-all">
                    <Link href={`/courses/${id}/quiz`}>
                        <FileQuestion className="mr-2 h-4 w-4" />
                        {t('start_final_quiz')}
                    </Link>
                </Button>
            </div>
        );
    }

    // Case 3: All requirements met, eligible for certificate
    return (
        <div className="my-6 p-4 bg-green-100 dark:bg-green-900/50 border border-green-200 dark:border-green-800 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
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
                                 {hasLegacyQuiz && (
                                    <li className="transition-colors bg-muted/20 hover:bg-muted/50">
                                        <Link href={`/courses/${course.id}/quiz`} className={cn("flex items-center p-4", !isCourseCompleted && "pointer-events-none opacity-50")}>
                                             {isLegacyQuizPassed ? (
                                                <CheckCircle className="h-5 w-5 mr-4 text-green-500" />
                                             ) : !isCourseCompleted ? (
                                                <Lock className="h-5 w-5 mr-4 text-muted-foreground" />
                                             ) : (
                                                <FileQuestion className="h-5 w-5 text-primary" />
                                             )}
                                             <div className="flex-1">
                                                <Button
                                                    asChild
                                                    variant="secondary"
                                                    className={cn(
                                                        "p-0 h-auto font-bold text-sm transition-all",
                                                        isCourseCompleted && "text-base"
                                                    )}
                                                >
                                                    <span>{t('final_quiz_title')}</span>
                                                </Button>
                                                {!isCourseCompleted && <p className="text-xs text-muted-foreground">{t('must_complete_100_to_get_certificate')}</p>}
                                             </div>
                                             <ChevronRight className="h-5 w-5 text-muted-foreground" />
                                        </Link>
                                    </li>
                                 )}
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
