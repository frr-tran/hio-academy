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
import { Checkbox } from '@/components/ui/checkbox';
import { cn, slugify } from '@/lib/utils';
import Link from 'next/link';
import { Progress } from '@/components/ui/progress';

export default function LessonDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const courseId = params.id as string;
  const lessonSlug = params.slug as string;

  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [lesson, setLesson] = useState<Module | undefined>(undefined);
  const [allProgress, setAllProgress] = useState<Map<string, LessonProgress>>(new Map());
  const [loading, setLoading] = useState(true);
  const [moduleProgress, setModuleProgress] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  
  const currentLessonId = lesson ? `${courseId}_${slugify(lesson.title)}` : '';
  const lessonProgress = allProgress.get(currentLessonId);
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
        
        if (foundLesson) {
          const currentProgress = allProgressData.get(`${courseId}_${slugify(foundLesson.title)}`);

          if (!currentProgress) {
             await markLessonProgress(user.uid, courseId, slugify(foundLesson.title), 'view');
          }
        }
      }
    } catch (error) {
      console.error('Failed to fetch lesson data:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not load lesson data.' });
    } finally {
      setLoading(false);
    }
  }, [user, courseId, lessonSlug, toast]);

  useEffect(() => {
    if (!authLoading) {
      fetchLessonData();
    }
  }, [authLoading, fetchLessonData]);

  const handleManualToggleComplete = async (completed: boolean) => {
    if (!user || !course || !lesson) return;
    
    const newStatus = completed ? 'complete' : 'incomplete';
    const lessonId = `${courseId}_${slugify(lesson.title)}`;

    // Optimistic update
    const updatedProgress = new Map(allProgress);
    updatedProgress.set(lessonId, { userId: user.uid, completed: completed, updatedAt: new Date() });
    setAllProgress(updatedProgress);

    try {
        await markLessonProgress(user.uid, course.id, slugify(lesson.title), newStatus);
        toast({
            title: "Progress Updated",
            description: `Lesson marked as ${completed ? 'complete' : 'incomplete'}.`
        });
    } catch(error) {
        console.error("Failed to mark lesson complete", error);
        // Revert on error
        const revertedProgress = new Map(allProgress);
        if (lessonProgress) {
            revertedProgress.set(lessonId, lessonProgress);
        } else {
            revertedProgress.delete(lessonId);
        }
        setAllProgress(revertedProgress);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not update your progress.' });
    }
  }

  // Effect for video progress tracking
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !user || !lesson) return;

    let progressSaveInterval: NodeJS.Timeout;

    const handleTimeUpdate = async () => {
        if (!video.duration) return;
        const progress = (video.currentTime / video.duration) * 100;
        setModuleProgress(progress);

        if (progress >= 75 && !isCompleted) {
            handleManualToggleComplete(true);
            toast({
                title: "Lesson Completed!",
                description: `You've finished "${lesson.title}".`,
            });
        }
    };
    
    const handlePlay = () => {
      const currentLessonProgress = allProgress.get(currentLessonId);
      if (currentLessonProgress?.videoTimestamp) {
        video.currentTime = currentLessonProgress.videoTimestamp;
      }
    }
    
    const saveVideoTimestamp = () => {
      if (video.currentTime > 0 && !isCompleted) {
        markLessonProgress(user.uid, courseId, lessonSlug, 'view', video.currentTime, moduleProgress);
      }
    }

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('play', handlePlay);
    progressSaveInterval = setInterval(saveVideoTimestamp, 5000);

    return () => {
        video.removeEventListener('timeupdate', handleTimeUpdate);
        video.removeEventListener('play', handlePlay);
        clearInterval(progressSaveInterval);
        saveVideoTimestamp();
    };

  }, [lesson, user, isCompleted, courseId, lessonSlug, toast, handleManualToggleComplete, allProgress, currentLessonId, moduleProgress]);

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
            return <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: module.content.replace(/\n/g, '<br />') }} />;
        case 'videoUrl':
            return (
                <div className="aspect-video">
                    <iframe
                        ref={videoRef as any}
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
                    <video controls ref={videoRef} src={module.fileUrl} className="w-full h-full rounded-lg bg-black">
                        Your browser does not support the video tag.
                    </video>
                </div>
            );
        case 'file':
            return (
                <Button asChild variant="outline">
                    <a href={module.fileUrl} target="_blank" rel="noopener noreferrer" download={module.fileName}>
                        <FileIcon className="mr-2 h-4 w-4" />
                        Download {module.fileName}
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
          <p>Lesson not found.</p>
          <Button onClick={() => router.push(`/courses/${courseId}`)} className="mt-4">
              Back to Course
          </Button>
        </div>
      );
  }
  
  const isVideoLesson = lesson.type === 'videoUpload' || lesson.type === 'videoUrl';

  return (
    <div className="max-w-4xl mx-auto">
        <Button variant="ghost" onClick={() => router.push(`/courses/${courseId}`)} className="mb-4">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Course Overview
        </Button>

        <Card>
            <CardHeader>
                <div className="flex items-center text-muted-foreground text-sm">
                    {renderModuleIcon(lesson.type)}
                    <span>Module</span>
                </div>
                <CardTitle className="text-4xl font-bold font-headline">{lesson.title}</CardTitle>
                {course && <CardDescription>From the course: {course.title}</CardDescription>}
            </CardHeader>
            <CardContent className="space-y-6">
                {renderModuleContent(lesson)}
                {(isVideoLesson && !isCompleted) && (
                    <div className="space-y-2 pt-4">
                        <div className="flex justify-between items-center text-sm text-muted-foreground">
                            <span>Lesson Progress</span>
                            <span>{Math.round(moduleProgress)}%</span>
                        </div>
                        <Progress value={moduleProgress} />
                    </div>
                )}
                <div className="space-y-6 pt-6 border-t">
                    <div className="flex items-center space-x-2">
                        <Checkbox
                            id="mark-complete"
                            checked={isCompleted}
                            onCheckedChange={(checked) => handleManualToggleComplete(!!checked)}
                        />
                        <label
                            htmlFor="mark-complete"
                            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                        >
                            Mark as completed
                        </label>
                    </div>
                    <div className="flex justify-between">
                        {previousLessonSlug ? (
                            <Button asChild variant="outline">
                                <Link href={`/courses/${courseId}/lessons/${previousLessonSlug}`}>
                                    <ArrowLeft className="mr-2 h-4 w-4" />
                                    Previous Lesson
                                </Link>
                            </Button>
                        ) : <div />}
                        {nextLessonSlug && (
                            <Button asChild>
                                <Link href={`/courses/${courseId}/lessons/${nextLessonSlug}`}>
                                    Next Lesson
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
