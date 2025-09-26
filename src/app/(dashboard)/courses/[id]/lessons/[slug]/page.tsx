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
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const currentLessonId = lesson ? `${courseId}_${slugify(lesson.title)}` : '';
  const lessonProgress = allProgress.get(currentLessonId);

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
          const lessonId = `${courseId}_${slugify(foundLesson.title)}`;
          const currentProgress = allProgressData.get(lessonId);

          if (foundLesson.type !== 'videoUrl' && foundLesson.type !== 'videoUpload') {
            if (!currentProgress || currentProgress.status !== 'complete') {
               await markLessonProgress(user.uid, courseId, slugify(foundLesson.title), { status: 'view' });
            }
          }
           setModuleProgress(currentProgress?.completed ? 100 : currentProgress?.progress || 0);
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
    
    const newStatus = completed ? 'complete' : 'uncomplete';
    const lessonId = `${courseId}_${slugify(lesson.title)}`;

    // Optimistic update
    const updatedProgress = new Map(allProgress);
    updatedProgress.set(lessonId, { completed: completed, updatedAt: new Date(), progress: completed ? 100 : 0 });
    setAllProgress(updatedProgress);
    setModuleProgress(completed ? 100 : 0);

    try {
        await markLessonProgress(user.uid, course.id, slugify(lesson.title), { status: newStatus });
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
        setModuleProgress(lessonProgress?.completed ? 100 : lessonProgress?.progress || 0);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not update your progress.' });
    }
  }

  const setupVideoProgressListener = useCallback(() => {
    if (!videoRef.current || !user || !course || !lesson) return;

    const video = videoRef.current;
    
    const handleTimeUpdate = async () => {
      if (!video) return;
      const progressPercentage = (video.currentTime / video.duration) * 100;
      setModuleProgress(Math.floor(progressPercentage));
      const lessonId = `${courseId}_${slugify(lesson.title)}`;
      const currentProgress = allProgress.get(lessonId);


      // Mark as complete if over 75% and not already marked
      if (progressPercentage >= 75 && !currentProgress?.completed) {
        
        const updatedProgress = new Map(allProgress);
        updatedProgress.set(lessonId, { completed: true, updatedAt: new Date(), progress: 100, timestamp: video.currentTime });
        setAllProgress(updatedProgress);
        setModuleProgress(100);

        await markLessonProgress(user.uid, course.id, slugify(lesson.title), {
          status: 'complete',
          progress: 100,
          timestamp: video.currentTime
        });

        toast({
            title: "Lesson Completed!",
            description: `You've completed "${lesson.title}".`,
        });

        if (progressIntervalRef.current) {
          clearInterval(progressIntervalRef.current);
          progressIntervalRef.current = null;
        }
      } else if (!currentProgress?.completed) {
        // Save progress periodically
        await markLessonProgress(user.uid, course.id, slugify(lesson.title), {
          status: 'view',
          progress: Math.floor(progressPercentage),
          timestamp: video.currentTime
        });
      }
    };
    
    const handleLoadedMetadata = () => {
        if (lessonProgress?.timestamp && video) {
            video.currentTime = lessonProgress.timestamp;
            setModuleProgress(lessonProgress.progress || 0);
        }
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    
    if (!lessonProgress?.completed) {
      progressIntervalRef.current = setInterval(handleTimeUpdate, 5000); // Save every 5 seconds
    }

    return () => {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }
      if (video) {
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      }
    };
  }, [user, course, lesson, lessonProgress, toast, allProgress, courseId]);

  useEffect(() => {
    const cleanup = setupVideoProgressListener();
    return cleanup;
  }, [setupVideoProgressListener]);

  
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
                    <video ref={videoRef} controls src={module.fileUrl} className="w-full h-full rounded-lg bg-black">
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

  const isVideoLesson = lesson?.type === 'videoUpload';
  const isCompleted = lessonProgress?.completed || false;
  
  const completedModules = course ? course.modules.filter(m => allProgress.get(`${course.id}_${slugify(m.title)}`)?.completed).length : 0;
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
          <p>Lesson not found.</p>
          <Button onClick={() => router.push(`/courses/${courseId}`)} className="mt-4">
              Back to Course
          </Button>
        </div>
      );
  }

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
                <div className="space-y-6 pt-6 border-t">
                    <div className="space-y-2">
                        <div className="flex justify-between items-center text-sm text-muted-foreground">
                            <span>Lesson Progress</span>
                            <span>{isCompleted ? 'Completed' : `${Math.floor(moduleProgress)}%`}</span>
                        </div>
                        <Progress value={moduleProgress} className="w-full" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-between items-center text-sm text-muted-foreground">
                            <span>Overall Course Progress</span>
                            <span>{Math.floor(courseProgressPercentage)}%</span>
                        </div>
                        <Progress value={courseProgressPercentage} className="w-full" />
                    </div>


                    { !isVideoLesson && (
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
                    )}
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
