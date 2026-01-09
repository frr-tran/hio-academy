

'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Module, markLessonProgress, LessonProgress } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { ArrowLeft, ArrowRight, CheckCircle, Circle, File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, Sparkles, Lightbulb, MessageSquare, Loader2, FileQuestion, Lock, Award } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn, slugify } from '@/lib/utils';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { Progress } from '@/components/ui/progress';
import { CommentsSection } from '@/components/course/comments-section';
import { AssistantFAB } from '@/components/assistant/assistant-trigger';
import { AssistantOutput } from '@/ai/flows/assistant-schemas';
import type { AssistantInput } from '@/ai/flows/assistant-schemas';
import { translateText } from '@/ai/flows/translate-text-flow';
import { useCourseLessonContext } from '../../layout';
import { getCourseFlowById } from '@/firebase/course-flows';


type AssistantRef = {
    handleQuickAction: (prompt: string, intent?: AssistantInput['forcedIntent']) => Promise<void>;
};

export default function LessonDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const { toast } = useToast();

  const { course, allProgress, updateProgressState, isLoading, hasAccess } = useCourseLessonContext();

  const courseId = params.id as string;
  const lessonSlug = params.slug as string;

  const [lesson, setLesson] = useState<Module | undefined>(undefined);
  const [summaryContent, setSummaryContent] = useState<string | null>(null);
  const [isSummaryPermanent, setIsSummaryPermanent] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [showCompletionDialog, setShowCompletionDialog] = useState(false);
  const [afterLearningFlow, setAfterLearningFlow] = useState<any>(null);
  const [isCompletingManually, setIsCompletingManually] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const quickActionRef = useRef<AssistantRef>(null);

  const getViTitle = useCallback((m?: Module): string => {
    if (!m || !m.title) return '';
    if (typeof m.title === 'string') return m.title;
    return m.title.vi || m.title.en || '';
  }, []);

  const lessonId = useMemo(() => {
    if (!course || !lessonSlug) return null;
    const foundLesson = course.modules.find(m => slugify(getViTitle(m)) === lessonSlug);
    return foundLesson ? `${course.id}_${slugify(getViTitle(foundLesson))}` : null;
  }, [course, lessonSlug, getViTitle]);

  const lessonProgress = useMemo(() => {
    return lessonId ? allProgress.get(lessonId) : undefined;
  }, [allProgress, lessonId]);

  const isCompleted = lessonProgress?.completed || false;
  
  useEffect(() => {
    if (lessonProgress?.summary) {
        const currentSummary = lessonProgress.summary[language];
        setSummaryContent(currentSummary || null);
        setIsSummaryPermanent(!!currentSummary);
    } else {
        setSummaryContent(null);
        setIsSummaryPermanent(false);
    }
  }, [lessonProgress, language]);

  useEffect(() => {
    if (course && lessonSlug) {
      const foundLesson = course.modules.find(m => slugify(getViTitle(m)) === lessonSlug);
      setLesson(foundLesson);
      
      if (foundLesson && user && lessonId) {
        const currentProgress = allProgress.get(lessonId);
        if (!currentProgress) {
           markLessonProgress(user.uid, course.id, slugify(getViTitle(foundLesson)), 'view', {});
        }
      }
    }
  }, [course, lessonSlug, user, getViTitle, allProgress, lessonId]);


  useEffect(() => {
    const autoTranslateSummary = async () => {
        if (isLoading || !lessonProgress?.summary || isTranslating || !lessonId || !user) return;

        const sourceLang = language === 'vi' ? 'en' : 'vi';
        const targetLang = language;
        const targetLanguageName = language === 'vi' ? 'Vietnamese' : 'English';

        const hasSource = !!lessonProgress.summary[sourceLang];
        const hasTarget = !!lessonProgress.summary[targetLang];

        if (hasSource && !hasTarget) {
            setIsTranslating(true);
            try {
                const result = await translateText({
                    textToTranslate: lessonProgress.summary[sourceLang]!,
                    targetLanguage: targetLanguageName,
                });
                
                const newSummaryContent = result.translatedText;
                setSummaryContent(newSummaryContent);
                setIsSummaryPermanent(true);
                
                const newSummaryObject = { ...lessonProgress.summary, [targetLang]: newSummaryContent };
                await markLessonProgress(user!.uid, courseId, lessonId.split('_').slice(1).join('_'), 'view', { summary: newSummaryObject });
                updateProgressState(lessonId, { summary: newSummaryObject });
                
            } catch (error) {
                console.error("Auto-translation failed:", error);
                toast({ variant: "destructive", title: "Translation Failed", description: "Could not automatically translate the summary." });
            } finally {
                setIsTranslating(false);
            }
        }
    };
    autoTranslateSummary();
  }, [language, lessonProgress, isLoading, isTranslating, user, courseId, lessonId, toast, updateProgressState]);

  const currentLessonIndex = useMemo(() => {
    if (!course || !lesson) return -1;
    const currentLessonViTitle = getViTitle(lesson);
    return course.modules.findIndex(m => getViTitle(m) === currentLessonViTitle);
  }, [course, lesson, getViTitle]);
  
  const nextLessonSlug = useMemo(() => {
    if (!course || currentLessonIndex === -1 || currentLessonIndex >= course.modules.length - 1) return null;
    const nextModule = course.modules[currentLessonIndex + 1];
    return slugify(getViTitle(nextModule));
  }, [course, currentLessonIndex, getViTitle]);


  const showCompletionNotification = useCallback(async (completedModules: number) => {
    if (!course) return;
    
    const totalModules = course.modules.length;
    const isCourseCompleted = totalModules > 0 && completedModules >= totalModules;
    
    if (isCourseCompleted) {
        if (course.courseFlowId) {
            const flow = await getCourseFlowById(course.courseFlowId);
            const afterLearningTrigger = flow?.triggerGroups.find(tg => tg.triggerType === 'after-learning');
            setAfterLearningFlow(afterLearningTrigger || null);
        }
        setShowCompletionDialog(true);
    } else {
        toast({
            title: t('lesson_completed'),
            description: nextLessonSlug ? t('well_done_move_on') : '',
            action: nextLessonSlug ? (
                <Button asChild size="sm">
                    <Link href={`/courses/${courseId}/lessons/${nextLessonSlug}`}>
                        {t('next_lesson')}
                    </Link>
                </Button>
            ) : undefined,
            duration: 8000,
        });
    }
  }, [course, courseId, nextLessonSlug, t, toast]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !user || !lessonId || !lesson || (lesson.type !== 'videoUpload' && lesson.type !== 'videoUrl')) return;

    const lessonSlugForProgress = lessonId.split('_').slice(1).join('_');

    let hasAutoCompleted = false;
    const watchedSecondsSet = new Set<number>();
    let isPlaying = false;
    
    const markCompletedSafely = async () => {
        if (!user || !courseId || hasAutoCompleted || isCompleted) return;
        
        hasAutoCompleted = true;
        
        try {
            await markLessonProgress(user.uid, courseId, lessonSlugForProgress, 'complete', { videoTimestamp: video.currentTime });
            
            const newProgressMap = new Map(allProgress);
            const currentProgress = newProgressMap.get(lessonId) || { completed: false, lessonId: lessonSlugForProgress, userId: user.uid, courseId: courseId, updatedAt: new Date() };
            newProgressMap.set(lessonId, { ...currentProgress, completed: true, updatedAt: new Date() });
            
            updateProgressState(lessonId, { completed: true, videoTimestamp: video.currentTime });

            const newlyCompletedCount = Array.from(newProgressMap.values()).filter(p => p.completed).length;
            
            showCompletionNotification(newlyCompletedCount);

        } catch (e) {
            hasAutoCompleted = false;
            console.error('Tự động hoàn thành thất bại:', e);
        }
    }

    const handleMetadata = () => {
      const duration = video.duration;
      if (!duration || !lessonProgress) return;

      const savedProgress = lessonProgress.videoTimestamp || 0;
      
      if (isCompleted) {
        video.currentTime = 0;
        return;
      }

      if (savedProgress > 0 && savedProgress < duration) {
        video.currentTime = savedProgress;
      }
    };
  
    const handlePlay = () => { isPlaying = true; };
    const handlePause = () => { isPlaying = false; };
  
    const saveVideoTimestamp = () => {
      if (!video || isCompleted || !isPlaying || video.currentTime === 0) return;
      markLessonProgress(user.uid, courseId, lessonSlugForProgress, 'view', { videoTimestamp: video.currentTime });
    };
    
    const shouldComplete = (watchedSeconds: number, duration: number) => {
        const threshold = 0.8;
        return duration > 0 && (watchedSeconds / duration) >= threshold;
    }

    const handleTimeUpdate = () => {
      if (!isPlaying || !video.duration) return;
      
      const roundedTime = Math.floor(video.currentTime);
      if (roundedTime >= 0) {
        watchedSecondsSet.add(roundedTime);
      }
      
      if (
        !isCompleted &&
        !hasAutoCompleted &&
        shouldComplete(watchedSecondsSet.size, video.duration)
      ) {
        markCompletedSafely();
      }
    };

    const handleEnded = () => {
        if (!isCompleted && !hasAutoCompleted) {
            markCompletedSafely();
        }
    };

    const progressSaveInterval = setInterval(saveVideoTimestamp, 5000);
  
    video.addEventListener('loadedmetadata', handleMetadata);
    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('ended', handleEnded);
  
    return () => {
      clearInterval(progressSaveInterval);
      if (videoRef.current) {
        saveVideoTimestamp(); 
      }
      video.removeEventListener('loadedmetadata', handleMetadata);
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('ended', handleEnded);
    };
  }, [lesson, user, courseId, isCompleted, allProgress, t, course, getViTitle, updateProgressState, lessonId, showCompletionNotification, lessonProgress]);

  const handleManualComplete = async () => {
    if (!user || !lessonId || !lesson || isCompleted) return;

    setIsCompletingManually(true);
    try {
        const lessonSlugForProgress = lessonId.split('_').slice(1).join('_');
        await markLessonProgress(user.uid, courseId, lessonSlugForProgress, 'complete', {});
        
        const newProgressMap = new Map(allProgress);
        const currentProgress = newProgressMap.get(lessonId) || { completed: false, lessonId: lessonSlugForProgress, userId: user.uid, courseId: courseId, updatedAt: new Date() };
        newProgressMap.set(lessonId, { ...currentProgress, completed: true, updatedAt: new Date() });
        
        updateProgressState(lessonId, { completed: true });

        const newlyCompletedCount = Array.from(newProgressMap.values()).filter(p => p.completed).length;
        showCompletionNotification(newlyCompletedCount);
    } catch (e) {
        console.error('Lỗi khi đánh dấu hoàn thành:', e);
        toast({
            variant: 'destructive',
            title: 'Lỗi',
            description: 'Không thể đánh dấu bài học là đã hoàn thành. Vui lòng thử lại.'
        });
    } finally {
        setIsCompletingManually(false);
    }
  };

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

  const renderModuleContent = (module: Module) => {
    switch (module.type) {
        case 'text':
            return <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: module.content }} />;
        case 'videoUrl':
        case 'videoUpload':
             return (
                <div className="aspect-video">
                    <video controls ref={videoRef} src={module.fileUrl || ''} className="w-full h-full rounded-lg bg-black">
                        {t('video_not_supported')}
                    </video>
                </div>
            );
        case 'file':
            return (
                <Button asChild variant="outline">
                    <a href={module.fileUrl || undefined} target="_blank" rel="noopener noreferrer" download={module.fileName ?? undefined}>
                        <FileIcon className="mr-2 h-4 w-4" />
                        {t('download')} {module.fileName}
                    </a>
                </Button>
            );
        default:
            return null;
    }
  }
  
  const handleAISummary = () => {
    if(quickActionRef.current) {
        quickActionRef.current.handleQuickAction("Summarize this lesson", 'summary');
    }
  }
  
  const handleSummaryGenerated = async (response: AssistantOutput) => {
    if (!user || !courseId || !lessonId) return;
  
    const isError = response.type === 'error' || !response.content;
    const isFallbackMessage = response.content?.includes("hệ thống chưa có phiên bản văn bản");
  
    setSummaryContent(response.content || "Có lỗi xảy ra, không thể tạo tóm tắt.");
  
    if (isError || isFallbackMessage) {
      setIsSummaryPermanent(false);
       if (!isFallbackMessage) {
        toast({
          variant: "destructive",
          title: "Không thể tóm tắt",
          description: response.content || "Bài học này không có nội dung để tóm tắt.",
        });
      }
      return;
    }
  
    setIsSummaryPermanent(true);
    try {
        const lessonSlugForProgress = lessonId.split('_').slice(1).join('_');
        const currentSummary = lessonProgress?.summary || {};
        const newSummary = { ...currentSummary, [language]: response.content };
        await markLessonProgress(user.uid, courseId, lessonSlugForProgress, 'view', { summary: newSummary });
        updateProgressState(lessonId, { summary: newSummary });
    } catch (error) {
        console.error("Failed to save summary to Firestore:", error);
        toast({
            variant: "destructive",
            title: "Lỗi",
            description: "Không thể lưu tóm tắt của bạn."
        });
    }
  };


  if (isLoading) {
    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-48 w-full" />
        </div>
    )
  }

  if (!lesson) {
    return (
      <div className="text-center">
        <p>{t('lesson_not_found')}</p>
        <Button onClick={() => router.push(`/courses/${courseId}`)} className="mt-4">
          {t('back_to_course')}
        </Button>
      </div>
    );
  }
  
  const lessonIndex = course?.modules.findIndex(m => getViTitle(m) === getViTitle(lesson)) ?? -1;

  const getPreviousLessonSlug = () => {
    if (!course || lessonIndex < 1) return null;
    const prevModule = course.modules[lessonIndex - 1];
    return slugify(getViTitle(prevModule));
  }

  const previousLessonSlug = getPreviousLessonSlug();
  
  const completedModules = course ? Array.from(allProgress.values()).filter(p => p.completed).length : 0;
  
  const totalModules = course ? course.modules.length : 0;
  const courseProgressPercentage = totalModules > 0 ? (completedModules / totalModules) * 100 : 0;
  
  const lessonTitle = typeof lesson.title === 'object' ? lesson.title[language] : lesson.title;
  const courseTitle = course ? (typeof course.title === 'object' ? course.title[language] : course.title) : '';
  const hasQuiz = course?.quiz && course.quiz.length > 0;
  const isLastLesson = !nextLessonSlug;
  const isCourseCompleted = totalModules > 0 ? completedModules >= totalModules : true;

  const renderCompletionDialogContent = () => {
    if (!course) return null;

    const hasFlowRequirements = afterLearningFlow && afterLearningFlow.actions.length > 0;
    
    if (hasFlowRequirements) {
        return (
            <>
                <AlertDialogHeader>
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
                        <Award className="h-6 w-6 text-green-600" />
                    </div>
                    <AlertDialogTitle className="text-center">{t('congrats_course_complete')}</AlertDialogTitle>
                    <AlertDialogDescription className="text-center">
                        {t('req_dialog_step_complete_desc')}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="sm:justify-center">
                    <AlertDialogCancel>{t('close')}</AlertDialogCancel>
                    <AlertDialogAction asChild>
                        <Link href={`/courses/${courseId}`}>{t('req_dialog_view_requirements')}</Link>
                    </AlertDialogAction>
                </AlertDialogFooter>
            </>
        )
    }

    // Default: no after-learning actions, go to certificate
    return (
        <>
            <AlertDialogHeader>
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
                    <Award className="h-6 w-6 text-green-600" />
                </div>
                <AlertDialogTitle className="text-center">{t('congrats_course_complete')}</AlertDialogTitle>
                <AlertDialogDescription className="text-center">
                    {t('you_are_eligible_for_certificate')}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="sm:justify-center">
                <AlertDialogCancel>{t('close')}</AlertDialogCancel>
                <AlertDialogAction asChild>
                    <Link href={`/courses/${courseId}/certificate`}>{t('get_your_certificate')}</Link>
                </AlertDialogAction>
            </AlertDialogFooter>
        </>
    );
};

  const showManualCompleteButton = !isCompleted && lesson.type !== 'videoUpload';

  return (
    <div className="max-w-4xl mx-auto">
        <AlertDialog open={showCompletionDialog} onOpenChange={setShowCompletionDialog}>
            <AlertDialogContent>
                {renderCompletionDialogContent()}
            </AlertDialogContent>
        </AlertDialog>

        <Button variant="ghost" onClick={() => router.push(`/courses/${courseId}`)} className="mb-2">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t('go_back_to_course_overview')}
        </Button>
        
        {course && (
            <div className="mb-4 space-y-2">
                <div className="flex justify-between items-center text-sm text-muted-foreground">
                    <span>{t('course_progress')}</span>
                    <span>{t('modules_completed', {completed: completedModules, total: totalModules})}</span>
                </div>
                <Progress value={courseProgressPercentage} />
            </div>
        )}

        <Card>
            <CardHeader>
                <div className="flex items-center text-muted-foreground text-sm">
                    {renderModuleIcon(lesson.type)}
                    <span>
                      {t('module')} {lessonIndex + 1}
                    </span>
                </div>
                <CardTitle className="text-2xl font-bold font-headline">{lessonTitle}</CardTitle>
                {course && <CardDescription>{t('from_course')} {courseTitle}</CardDescription>}
            </CardHeader>
            <CardContent className="space-y-6">
                {renderModuleContent(lesson)}

                {showManualCompleteButton && (
                  <div className="pt-6 border-t">
                      <Button onClick={handleManualComplete} disabled={isCompletingManually}>
                          {isCompletingManually ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                          Đánh dấu là đã hoàn thành
                      </Button>
                  </div>
                )}
                
                <div className="space-y-6 pt-6 border-t">

                    <div className="flex justify-between">
                        {previousLessonSlug ? (
                            <Button asChild variant="outline">
                                <Link href={`/courses/${courseId}/lessons/${previousLessonSlug}`}>
                                    <ArrowLeft className="mr-2 h-4 w-4" />
                                    {t('previous_lesson')}
                                </Link>
                            </Button>
                        ) : <div />}

                        {nextLessonSlug ? (
                            <Button asChild>
                                <Link href={`/courses/${courseId}/lessons/${nextLessonSlug}`}>
                                    {t('next_lesson')}
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                </Link>
                            </Button>
                        ) : isLastLesson && hasQuiz ? (
                            <Button asChild disabled={!isCourseCompleted} variant={isCourseCompleted ? 'secondary' : 'default'} className={cn("transition-all", !isCourseCompleted && "bg-gray-400")}>
                                <Link href={`/courses/${courseId}/quiz`} className={cn(!isCourseCompleted && "pointer-events-none")}>
                                    {!isCourseCompleted ? <Lock className="mr-2 h-4 w-4" /> : <FileQuestion className="mr-2 h-4 w-4" />}
                                    {t('start_final_quiz')}
                                </Link>
                            </Button>
                        ) : null}
                    </div>
                </div>
            </CardContent>
        </Card>

        <Card className="mt-8">
            <CardHeader>
                <CardTitle className="text-xl">{t('lesson_summary')}</CardTitle>
                <CardDescription>{t('lesson_summary_desc')}</CardDescription>
            </CardHeader>
            <CardContent>
                {isTranslating ? (
                     <div className="flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Translating summary...</span>
                    </div>
                ) : summaryContent && isSummaryPermanent ? (
                    <div className="space-y-4">
                        <div className="prose dark:prose-invert max-w-none text-sm" dangerouslySetInnerHTML={{ __html: summaryContent }} />
                    </div>
                ) : (
                    <div className="space-y-4">
                         {summaryContent && !isSummaryPermanent && (
                            <div className="prose dark:prose-invert max-w-none text-sm" dangerouslySetInnerHTML={{ __html: summaryContent }} />
                         )}
                        <Button onClick={handleAISummary}>
                            <Sparkles className="mr-2 h-4 w-4" />
                            {summaryContent && !isSummaryPermanent ? t('try_again') : t('summarize_with_ai')}
                        </Button>
                    </div>
                )}
            </CardContent>
        </Card>

        <Card className="mt-8">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl">
                    <Lightbulb className="text-yellow-400 h-5 w-5" />
                    {t('effective_learning_tips')}
                </CardTitle>
                <CardDescription>{t('effective_learning_tips_desc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                 <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 mt-1">
                        <Sparkles className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                        <h4 className="font-semibold">{t('use_ai_assistant')}</h4>
                        <p className="text-sm text-muted-foreground">
                            {t('use_ai_assistant_desc')}
                        </p>
                    </div>
                </div>
                <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 mt-1">
                         <MessageSquare className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                        <h4 className="font-semibold">{t('join_discussion')}</h4>
                        <p className="text-sm text-muted-foreground">
                            {t('join_discussion_desc')}
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>

        <div className="mt-8">
            <CommentsSection courseId={courseId} lessonSlug={lessonId?.split('_').slice(1).join('_')} />
        </div>
        <AssistantFAB 
            ref={quickActionRef} 
            contextType="lesson" 
            course={course} 
            lesson={lesson}
            onSummaryGenerated={handleSummaryGenerated}
            className="bottom-6 right-6"
        />
    </div>
  )
}
