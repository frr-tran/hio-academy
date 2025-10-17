
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course, Module, markLessonProgress, getLessonProgressForCourse, LessonProgress } from '@/lib/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, ArrowRight, CheckCircle, Circle, File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn, slugify } from '@/lib/utils';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { Progress } from '@/components/ui/progress';

export default function LessonDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();

  const courseId = params.id as string;
  const lessonSlug = params.slug as string;

  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [lesson, setLesson] = useState<Module | undefined>(undefined);
  const [allProgress, setAllProgress] = useState<Map<string, LessonProgress>>(new Map());
  const [loading, setLoading] = useState(true);

  const videoRef = useRef<HTMLVideoElement>(null);
  const prevProgressRef = useRef<Map<string, LessonProgress>>();
  
  const lessonId = `${courseId}_${lessonSlug}`;
  const lessonProgress = allProgress.get(lessonId);
  const isCompleted = lessonProgress?.completed || false;


  const fetchLessonData = useCallback(async () => {
    if (!user || !courseId || !lessonSlug) return;
    setLoading(true);
    try {
      const [fetchedCourse, allProgressData] = await Promise.all([
        getCourseById(courseId),
        getLessonProgressForCourse(user.uid, courseId)
      ]);

      if (fetchedCourse) {
        const foundLesson = fetchedCourse.modules.find(m => slugify(m.title) === lessonSlug);
        setCourse(fetchedCourse);
        setLesson(foundLesson);
        setAllProgress(allProgressData);
        prevProgressRef.current = new Map(allProgressData);
        
        if (foundLesson) {
          const currentProgress = allProgressData.get(`${courseId}_${lessonSlug}`);

          if (!currentProgress) {
             await markLessonProgress(user.uid, courseId, lessonSlug, 'view');
          }
        }
      }
    } catch (error) {
      console.error('Không thể tìm nạp dữ liệu bài học:', error);
      toast({ variant: 'destructive', title: t('error'), description: 'Không thể tải dữ liệu bài học.' });
    } finally {
      setLoading(false);
    }
  }, [user, courseId, lessonSlug, toast, t]);

  useEffect(() => {
    if (!authLoading) {
      fetchLessonData();
    }
  }, [authLoading, fetchLessonData]);

  const showCompletionToast = (updatedProgress: Map<string, LessonProgress>) => {
    if (!course) return;

    const completedModulesCount = Array.from(updatedProgress.values()).filter(p => p.completed).length;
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
      const current = updated.get(lessonIdentifier) || { userId: user!.uid, courseId, lessonId: lessonSlug, completed: false, updatedAt: new Date() };
      updated.set(lessonIdentifier, { ...current, ...progressUpdate, updatedAt: new Date() });
      return updated;
    });
  };

  useEffect(() => {
    const prevProgress = prevProgressRef.current;
    if (!prevProgress || !course) return;
    
    const newlyCompletedLesson = Array.from(allProgress.keys()).find(key => {
        const current = allProgress.get(key);
        const prev = prevProgress.get(key);
        return current?.completed && !prev?.completed;
    });

    if (newlyCompletedLesson) {
        showCompletionToast(allProgress);
    }
    
    prevProgressRef.current = new Map(allProgress);
  }, [allProgress, course]);


  const handleManualToggleComplete = useCallback(async (completed: boolean) => {
    if (!user || !course || !lesson) return;
    
    const newStatus = completed ? 'complete' : 'incomplete';

    updateProgressState(lessonId, { completed });

    try {
        await markLessonProgress(user.uid, course.id, lessonSlug, newStatus);
    } catch(error) {
        console.error("Không thể đánh dấu bài học hoàn thành", error);
        setAllProgress(prev => new Map(prev)); // Revert state on error
        toast({ variant: 'destructive', title: t('error'), description: 'Không thể cập nhật tiến độ của bạn.' });
    }
  }, [user, course, lesson, toast, lessonId, lessonSlug, t]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !user || !lesson || (lesson.type !== 'videoUpload' && lesson.type !== 'videoUrl')) return;

    let hasAutoCompleted = false;
    const watchedSecondsSet = new Set<number>();
    let isPlaying = false;
    
    const markCompletedSafely = async (watchedSeconds: number) => {
        if (!user || !courseId || !lessonSlug || hasAutoCompleted) return;
        
        hasAutoCompleted = true; // Prevent multiple calls
        
        try {
            await markLessonProgress(user.uid, courseId, lessonSlug, 'complete', video.currentTime);
            updateProgressState(`${courseId}_${lessonSlug}`, { completed: true, videoTimestamp: video.currentTime });

        } catch (e) {
            hasAutoCompleted = false; // Allow retry if API call fails
            console.error('Tự động hoàn thành thất bại:', e);
        }
    }

    const handleMetadata = () => {
      const duration = video.duration;
      if (!duration) return;

      const savedProgress = allProgress.get(lessonId)?.videoTimestamp || 0;
      
      if (isCompleted) {
        video.currentTime = 0;
        return;
      }

      // Resume from saved progress if it exists and is valid
      if (savedProgress > 0 && savedProgress < duration) {
        video.currentTime = savedProgress;
      }
    };
  
    const handlePlay = () => { isPlaying = true; };
    const handlePause = () => { isPlaying = false; };
  
    const saveVideoTimestamp = () => {
      if (!video || isCompleted || !isPlaying || video.currentTime === 0) return;
      markLessonProgress(user.uid, courseId, lessonSlug, 'view', video.currentTime);
    };
    
    const shouldComplete = (watchedSeconds: number, duration: number) => {
        const threshold = duration < 30 ? 1 : 0.8;
        return duration > 0 && (watchedSeconds / duration) >= threshold;
    }

    const handleTimeUpdate = () => {
      if (!isPlaying) return;
      
      const duration = video.duration;
      if (!duration) return;

      const roundedTime = Math.floor(video.currentTime);
      if (roundedTime >= 0 && roundedTime < duration) {
        watchedSecondsSet.add(roundedTime);
      }
      
      const watchedSeconds = watchedSecondsSet.size;
      
      if (
        !isCompleted &&
        !hasAutoCompleted &&
        shouldComplete(watchedSeconds, duration)
      ) {
        markCompletedSafely(watchedSeconds);
      }
    };

    const handleEnded = () => {
        if (!isCompleted && !hasAutoCompleted) {
            // Mark as complete when video ends, regardless of watched percentage
            // This handles cases where user seeks forward
            markCompletedSafely(video.duration);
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
        saveVideoTimestamp(); // Save final position
      }
      video.removeEventListener('loadedmetadata', handleMetadata);
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('ended', handleEnded);
    };
  }, [lesson, user, courseId, lessonSlug, isCompleted, allProgress, toast, lessonId, t]);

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
            return (
                <div className="aspect-video">
                    <iframe
                        src={module.content}
                        className="w-full h-full rounded-lg"
                        title={module.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen>
                    </iframe>
                </div>
            );
        case 'videoUpload':
             return (
                <div className="aspect-video">
                    <video controls ref={videoRef} src={module.fileUrl ?? undefined} className="w-full h-full rounded-lg bg-black">
                        {t('video_not_supported')}
                    </video>
                </div>
            );
        case 'file':
            return (
                <Button asChild variant="outline">
                    <a href={module.fileUrl ?? undefined} target="_blank" rel="noopener noreferrer" download={module.fileName ?? undefined}>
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
    const currentIndex = course.modules.findIndex(m => m.title === lesson.title);
    if (currentIndex > 0) {
        return slugify(course.modules[currentIndex - 1].title);
    }
    return null;
  }

  const getNextLessonSlug = () => {
    if (!course || !lesson) return null;
    const currentIndex = course.modules.findIndex(m => m.title === lesson.title);
    if (currentIndex > -1 && currentIndex < course.modules.length - 1) {
        return slugify(course.modules[currentIndex + 1].title);
    }
    return null;
  }
  const previousLessonSlug = getPreviousLessonSlug();
  const nextLessonSlug = getNextLessonSlug();

  const completedModules = course ? Array.from(allProgress.values()).filter(p => p.completed).length : 0;
  const totalModules = course ? course.modules.length : 0;
  const courseProgressPercentage = totalModules > 0 ? (completedModules / totalModules) * 100 : 0;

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
  
  const isVideoLesson = lesson.type === 'videoUpload' || lesson.type === 'videoUrl';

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
                    <span>{`${completedModules} / ${totalModules} ${t('modules')}`}</span>
                </div>
                <Progress value={courseProgressPercentage} />
            </div>
        )}

        <Card>
            <CardHeader>
                <div className="flex items-center text-muted-foreground text-sm">
                    {renderModuleIcon(lesson.type)}
                    <span>{`${t('module')} ${course?.modules.findIndex(m => m.title === lesson.title) + 1}`}</span>
                </div>
                <CardTitle className="text-4xl font-bold font-headline">{lesson.title}</CardTitle>
                {course && <CardDescription>{t('from_course')} {course.title}</CardDescription>}
            </CardHeader>
            <CardContent className="space-y-6">
                {renderModuleContent(lesson)}

                <div className="flex justify-center pt-6 border-t">
                    <Button
                        variant={isCompleted ? 'secondary' : 'default'}
                        onClick={() => handleManualToggleComplete(!isCompleted)}
                    >
                        {isCompleted ? (
                            <>
                                <CheckCircle className="mr-2 h-4 w-4" />
                                Đã hoàn thành (Đánh dấu chưa hoàn thành)
                            </>
                        ) : (
                            <>
                                <Circle className="mr-2 h-4 w-4" />
                                Đánh dấu đã hoàn thành
                            </>
                        )}
                    </Button>
                </div>
                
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
    </div>
  )
}

    