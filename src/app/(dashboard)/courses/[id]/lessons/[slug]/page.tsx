'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter, usePathname, useSearchParams } from 'next/navigation';
import { getCourseById, Course, Module, markLessonProgress, getLessonProgressForCourse, LessonProgress } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, ArrowRight, CheckCircle, Circle, File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, Sparkles, Lightbulb, MessageSquare, Loader2 } from 'lucide-react';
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


type AssistantRef = {
    handleQuickAction: (prompt: string, intent?: AssistantInput['forcedIntent']) => Promise<void>;
};

export default function LessonDetailPage() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { user, loading: authLoading } = useAuth();
  const { t, language } = useTranslation();
  const { toast } = useToast();

  const courseId = params.id as string;
  const lessonSlug = params.slug as string;

  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [lesson, setLesson] = useState<Module | undefined>(undefined);
  const [allProgress, setAllProgress] = useState<Map<string, LessonProgress>>(new Map());
  const [loading, setLoading] = useState(true);
  const [summaryContent, setSummaryContent] = useState<string | null>(null);
  const [isSummaryPermanent, setIsSummaryPermanent] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);


  const videoRef = useRef<HTMLVideoElement>(null);
  const quickActionRef = useRef<AssistantRef>(null);

  // Use a consistent slug based on the Vietnamese title for progress tracking
  const consistentLessonSlug = lesson ? slugify(typeof lesson.title === 'object' ? lesson.title.vi : lesson.title) : lessonSlug;
  const lessonId = `${courseId}_${consistentLessonSlug}`;
  const lessonProgress = allProgress.get(lessonId);
  const isCompleted = lessonProgress?.completed || false;
  

  useEffect(() => {
    // Set summary from Firestore progress data when it loads
    if (lessonProgress?.summary) {
        const currentSummary = lessonProgress.summary[language];
        setSummaryContent(currentSummary || null);
        setIsSummaryPermanent(!!currentSummary);
    }
  }, [lessonProgress, language]);


  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      if (hash.startsWith('#comment-')) {
        const commentId = hash.substring(1); // Remove #
        const el = document.getElementById(commentId);
        if (el) {
          // Use timeout to make sure the element is rendered and painted
          setTimeout(() => {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('animate-pulse-once');
          }, 500); // Adjust delay if necessary
        }
      }
    }
  }, [pathname, searchParams]); // Rerun when path or search params change, including hash


  const fetchLessonData = useCallback(async () => {
    if (!user || !courseId || !lessonSlug) return;
    setLoading(true);
    try {
      const [fetchedCourse, allProgressData] = await Promise.all([
        getCourseById(courseId),
        getLessonProgressForCourse(user.uid, courseId)
      ]);

      if (fetchedCourse) {
        const foundLesson = fetchedCourse.modules.find(m => {
            // Find lesson by matching slug against either language title
            const titleVi = typeof m.title === 'object' ? m.title.vi : m.title;
            const titleEn = typeof m.title === 'object' ? m.title.en : m.title;
            return slugify(titleVi) === lessonSlug || slugify(titleEn) === lessonSlug;
        });
        setCourse(fetchedCourse);
        setLesson(foundLesson);
        setAllProgress(allProgressData);
        
        if (foundLesson) {
          const consistentSlug = slugify(typeof foundLesson.title === 'object' ? foundLesson.title.vi : foundLesson.title);
          const currentProgress = allProgressData.get(`${courseId}_${consistentSlug}`);
          const currentSummary = currentProgress?.summary?.[language];

          setSummaryContent(currentSummary || null);
          setIsSummaryPermanent(!!currentSummary);

          if (!currentProgress) {
             await markLessonProgress(user.uid, courseId, consistentSlug, 'view', {});
          }
        }
      }
    } catch (error) {
      console.error('Không thể tìm nạp dữ liệu bài học:', error);
      toast({ variant: 'destructive', title: t('error'), description: 'Không thể tải dữ liệu bài học.' });
    } finally {
      setLoading(false);
    }
  }, [user, courseId, lessonSlug, toast, t, language]);

  useEffect(() => {
    if (!authLoading) {
      fetchLessonData();
    }
  }, [authLoading, fetchLessonData]);

  // Auto-translation logic
  useEffect(() => {
    const autoTranslateSummary = async () => {
        if (loading || authLoading || !lessonProgress?.summary || isTranslating) return;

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
                
                // Save the new translation to Firestore
                const newSummaryObject = { ...lessonProgress.summary, [targetLang]: newSummaryContent };
                await markLessonProgress(user!.uid, courseId, consistentLessonSlug, 'view', { summary: newSummaryObject });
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
  }, [language, lessonProgress, loading, authLoading, isTranslating, user, courseId, consistentLessonSlug, lessonId, toast]);


  const showCompletionToast = () => {
    if (!course) return;

    const completedModulesCount = Array.from(allProgress.values()).filter(p => p.completed).length + 1; // +1 for the current one being completed
    const totalModules = course.modules.length;
    
    if (totalModules > 0 && completedModulesCount === totalModules) {
        toast({
            title: t('congrats_course_complete'),
            description: t('you_are_eligible_for_certificate'),
            action: (
              <Button asChild size="sm">
                  <Link href={`/courses/${courseId.replace(/\.+$/, '')}/certificate`}>{t('get_your_certificate')}</Link>
              </Button>
            ),
            duration: 10000,
        });
    } else {
        toast({
            title: t('lesson_completed'),
            description: t('well_done_move_on')
        });
    }
  };


  const updateProgressState = (lessonIdentifier: string, progressUpdate: Partial<LessonProgress>) => {
    setAllProgress(prev => {
      const updated = new Map(prev);
      const current = updated.get(lessonIdentifier) || { userId: user!.uid, courseId, lessonId: lessonIdentifier.split('_').pop()!, completed: false, updatedAt: new Date() };
      updated.set(lessonIdentifier, { ...current, ...progressUpdate, updatedAt: new Date() });
      return updated;
    });
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !user || !lesson || (lesson.type !== 'videoUpload' && lesson.type !== 'videoUrl')) return;

    const consistentSlug = slugify(typeof lesson.title === 'object' ? lesson.title.vi : lesson.title);
    const consistentLessonId = `${courseId}_${consistentSlug}`;

    let hasAutoCompleted = false;
    const watchedSecondsSet = new Set<number>();
    let isPlaying = false;
    
    const markCompletedSafely = async () => {
        if (!user || !courseId || !consistentSlug || hasAutoCompleted || isCompleted) return;
        
        hasAutoCompleted = true; // Prevent multiple calls
        
        try {
            await markLessonProgress(user.uid, courseId, consistentSlug, 'complete', { videoTimestamp: video.currentTime });
            updateProgressState(consistentLessonId, { completed: true, videoTimestamp: video.currentTime });
            showCompletionToast();

        } catch (e) {
            hasAutoCompleted = false; // Allow retry if API call fails
            console.error('Tự động hoàn thành thất bại:', e);
        }
    }

    const handleMetadata = () => {
      const duration = video.duration;
      if (!duration) return;

      const savedProgress = allProgress.get(consistentLessonId)?.videoTimestamp || 0;
      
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
      if (!video || isCompleted || !isPlaying || video.currentTime === 0 || !consistentSlug) return;
      markLessonProgress(user.uid, courseId, consistentSlug, 'view', { videoTimestamp: video.currentTime });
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
  }, [lesson, user, courseId, isCompleted, allProgress, toast, t, course]);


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
  
  const getPreviousLessonSlug = () => {
    if (!course || !lesson) return null;
    const currentIndex = course.modules.findIndex(m => {
        const titleVi = typeof m.title === 'object' ? m.title.vi : m.title;
        const lessonTitleVi = typeof lesson.title === 'object' ? lesson.title.vi : lesson.title;
        return titleVi === lessonTitleVi;
    });
    if (currentIndex > 0) {
        const prevModule = course.modules[currentIndex - 1];
        const prevTitleVi = typeof prevModule.title === 'object' ? prevModule.title.vi : prevModule.title;
        return slugify(prevTitleVi);
    }
    return null;
  }

  const getNextLessonSlug = () => {
    if (!course || !lesson) return null;
    const currentIndex = course.modules.findIndex(m => {
        const titleVi = typeof m.title === 'object' ? m.title.vi : m.title;
        const lessonTitleVi = typeof lesson.title === 'object' ? lesson.title.vi : lesson.title;
        return titleVi === lessonTitleVi;
    });
    if (currentIndex > -1 && currentIndex < course.modules.length - 1) {
        const nextModule = course.modules[currentIndex + 1];
        const nextTitleVi = typeof nextModule.title === 'object' ? nextModule.title.vi : nextModule.title;
        return slugify(nextTitleVi);
    }
    return null;
  }
  const previousLessonSlug = getPreviousLessonSlug();
  const nextLessonSlug = getNextLessonSlug();

  const completedModules = course ? Array.from(allProgress.values()).filter(p => p.completed).length : 0;
  const totalModules = course ? course.modules.length : 0;
  const courseProgressPercentage = totalModules > 0 ? (completedModules / totalModules) * 100 : 0;

  const handleAISummary = () => {
    if(quickActionRef.current) {
        quickActionRef.current.handleQuickAction(t('assistant_suggestion_summarize_lesson'), 'summary');
    }
  }
  
  const handleSummaryGenerated = async (response: AssistantOutput) => {
    if (!user || !courseId || !consistentLessonSlug) return;
  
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
        const currentSummary = lessonProgress?.summary || {};
        const newSummary = { ...currentSummary, [language]: response.content };
        await markLessonProgress(user.uid, courseId, consistentLessonSlug, 'view', { summary: newSummary });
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


  if (loading || authLoading) {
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
  
  const lessonTitle = typeof lesson.title === 'object' ? lesson.title[language] : lesson.title;
  const courseTitle = course ? (typeof course.title === 'object' ? course.title[language] : course.title) : '';


  return (
    <div className="max-w-4xl mx-auto">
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
                    <span>{t('module')} {course?.modules.findIndex(m => (typeof m.title === 'object' ? m.title.vi : m.title) === (typeof lesson.title === 'object' ? lesson.title.vi : lesson.title)) + 1}</span>
                </div>
                <CardTitle className="text-4xl font-bold font-headline">{lessonTitle}</CardTitle>
                {course && <CardDescription>{t('from_course')} {courseTitle}</CardDescription>}
            </CardHeader>
            <CardContent className="space-y-6">
                {renderModuleContent(lesson)}
                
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
                        {nextLessonSlug && (
                            <Button asChild>
                                <Link href={`/courses/${courseId}/lessons/${nextLessonSlug}`}>
                                    {t('next_lesson')}
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                </Link>

                            </Button>
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>

        <Card className="mt-8">
            <CardHeader>
                <CardTitle>{t('lesson_summary')}</CardTitle>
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
                <CardTitle className="flex items-center gap-2">
                    <Lightbulb className="text-yellow-400" />
                    {t('effective_learning_tips')}
                </CardTitle>
                <CardDescription>{t('effective_learning_tips_desc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                 <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 mt-1">
                        <Sparkles className="h-5 w-5 text-primary" />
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
                         <MessageSquare className="h-5 w-5 text-primary" />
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
            <CommentsSection courseId={courseId} lessonSlug={consistentLessonSlug} />
        </div>
        <AssistantFAB 
            ref={quickActionRef} 
            contextType="lesson" 
            course={course} 
            lesson={lesson}
            onSummaryGenerated={handleSummaryGenerated}
        />
    </div>
  )
}
