'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course, Module, markLessonProgress, getLessonProgressForCourse, LessonProgress, QuizQuestion } from '@/lib/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, ArrowRight, CheckCircle, Circle, File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, HelpCircle, XCircle, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { cn, slugify } from '@/lib/utils';
import Link from 'next/link';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

function QuizModule({ 
    lesson,
    onComplete,
    initialProgress,
}: { 
    lesson: Module,
    onComplete: (score: number) => void,
    initialProgress?: LessonProgress,
}) {
    const [answers, setAnswers] = useState<Record<number, number>>({});
    const [submitted, setSubmitted] = useState(false);
    const [score, setScore] = useState<number | null>(null);

    useEffect(() => {
        if (initialProgress?.completed) {
            setSubmitted(true);
            setScore(initialProgress.quizScore ?? 0);
        }
    }, [initialProgress]);

    const handleAnswerChange = (questionIndex: number, optionIndex: number) => {
        setAnswers(prev => ({ ...prev, [questionIndex]: optionIndex }));
    };

    const handleSubmit = () => {
        const correctAnswers = lesson.questions!.reduce((count, question, index) => {
            return answers[index] === question.correctAnswer ? count + 1 : count;
        }, 0);
        
        const calculatedScore = Math.round((correctAnswers / lesson.questions!.length) * 100);
        setScore(calculatedScore);
        setSubmitted(true);
        onComplete(calculatedScore);
    };
    
    const handleRetry = () => {
        setAnswers({});
        setSubmitted(false);
        setScore(null);
    }

    if (!lesson.questions || lesson.questions.length === 0) {
        return <p>This quiz has no questions.</p>;
    }
    
    const isPassed = score !== null && score >= 80;

    return (
        <div className="space-y-8">
            {lesson.questions.map((q, qIndex) => (
                <div key={qIndex} className={cn(
                    "p-4 rounded-lg border",
                    submitted && (answers[qIndex] === q.correctAnswer ? "border-green-500 bg-green-500/10" : "border-red-500 bg-red-500/10")
                )}>
                    <p className="font-semibold mb-4">{qIndex + 1}. {q.question}</p>
                    <RadioGroup
                        value={String(answers[qIndex])}
                        onValueChange={(value) => handleAnswerChange(qIndex, Number(value))}
                        disabled={submitted}
                    >
                        {q.options.map((option, oIndex) => (
                            <div key={oIndex} className="flex items-center space-x-2">
                                <RadioGroupItem value={String(oIndex)} id={`q${qIndex}o${oIndex}`} />
                                <Label htmlFor={`q${qIndex}o${oIndex}`} className={cn(
                                    "flex-1",
                                    submitted && oIndex === q.correctAnswer && "text-green-700 dark:text-green-400 font-bold",
                                    submitted && answers[qIndex] === oIndex && oIndex !== q.correctAnswer && "text-red-700 dark:text-red-400 line-through"
                                )}>
                                    {option}
                                </Label>
                                {submitted && oIndex === q.correctAnswer && <CheckCircle className="h-5 w-5 text-green-500" />}
                                {submitted && answers[qIndex] === oIndex && oIndex !== q.correctAnswer && <XCircle className="h-5 w-5 text-red-500" />}
                            </div>
                        ))}
                    </RadioGroup>
                </div>
            ))}
            {!submitted && (
                <Button onClick={handleSubmit} disabled={Object.keys(answers).length !== lesson.questions.length}>
                    Submit Quiz
                </Button>
            )}
            {submitted && (
                <div className="p-4 rounded-lg text-center space-y-4" style={{ backgroundColor: isPassed ? 'hsl(var(--primary) / 0.1)' : 'hsl(var(--destructive) / 0.1)'}}>
                    <h3 className="text-2xl font-bold">Your Score: {score}%</h3>
                    {isPassed ? (
                        <p className="text-primary/90">Congratulations, you passed! This lesson is now marked as complete.</p>
                    ) : (
                        <div className="space-y-2">
                            <p className="text-destructive/90">You need a score of 80% or higher to pass.</p>
                            <Button onClick={handleRetry} variant="secondary">
                                <RefreshCw className="mr-2 h-4 w-4" />
                                Try Again
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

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

  const videoRef = useRef<HTMLVideoElement>(null);
  
  const lessonId = lesson ? `${courseId}_${slugify(lesson.title)}` : '';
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
        
        if (foundLesson) {
          const currentLessonId = `${courseId}_${slugify(foundLesson.title)}`;
          const currentProgress = allProgressData.get(currentLessonId);

          if (!currentProgress) {
             await markLessonProgress(user.uid, courseId, currentLessonId, 'view');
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

  const updateProgressState = (lessonIdentifier: string, progressUpdate: Partial<LessonProgress>) => {
    const updatedProgressMap = new Map(allProgress);
    const currentProgress = updatedProgressMap.get(lessonIdentifier) || { userId: user!.uid, courseId: courseId, completed: false, updatedAt: new Date() };
    updatedProgressMap.set(lessonIdentifier, { ...currentProgress, ...progressUpdate, updatedAt: new Date() });
    setAllProgress(updatedProgressMap);
  };


  const handleQuizComplete = useCallback(async (score: number) => {
    if (!user || !course || !lesson) return;
    
    const passScore = 80;
    const passed = score >= passScore;
    const currentLessonId = `${courseId}_${slugify(lesson.title)}`;

    updateProgressState(currentLessonId, { completed: passed, quizScore: score });

    try {
        await markLessonProgress(user.uid, course.id, currentLessonId, passed ? 'complete' : 'incomplete', score);
        if (passed) {
            toast({
                title: "Lesson Completed!",
                description: `Great job! You scored ${score}%.`
            });
        } else {
             toast({
                variant: 'destructive',
                title: "Quiz Failed",
                description: `You scored ${score}%. You need ${passScore}% to pass.`,
            });
        }
    } catch(error) {
        console.error("Failed to save quiz progress", error);
        setAllProgress(allProgress); // Revert optimistic update on error
        toast({ variant: 'destructive', title: 'Error', description: 'Could not save your quiz score.' });
    }
  }, [user, course, lesson, allProgress, toast, courseId]);

  const handleManualToggleComplete = useCallback(async (completed: boolean) => {
    if (!user || !course || !lesson) return;
    
    const newStatus = completed ? 'complete' : 'incomplete';
    const currentLessonId = `${courseId}_${slugify(lesson.title)}`;

    updateProgressState(currentLessonId, { completed });

    try {
        await markLessonProgress(user.uid, course.id, currentLessonId, newStatus);
        if (completed) {
            toast({
                title: "Lesson Completed!",
                description: "Great job! You've completed this lesson."
            });
        }
    } catch(error) {
        console.error("Failed to mark lesson complete", error);
        setAllProgress(allProgress);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not update your progress.' });
    }
  }, [user, course, lesson, allProgress, toast, courseId]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !user || !lesson || (lesson.type !== 'videoUpload' && lesson.type !== 'videoUrl')) return;

    let hasAutoCompleted = false;
    const watchedSecondsSet = new Set<number>();
    let isPlaying = false;

    const isFirstAttempt = !isCompleted;
    
    const markCompletedSafely = async (watchedSeconds: number) => {
        if (!user || !courseId || !lessonSlug || !isFirstAttempt || hasAutoCompleted) return;
        
        hasAutoCompleted = true; // Prevent multiple calls
        const currentLessonId = `${courseId}_${slugify(lesson.title)}`;
        
        try {
            await markLessonProgress(user.uid, courseId, currentLessonId, 'complete', video.currentTime);

            updateProgressState(currentLessonId, { completed: true, videoTimestamp: video.currentTime });

            toast({ title: "Lesson Completed!", description: "Great job! Moving to the next lesson." });
        } catch (e) {
            hasAutoCompleted = false; // Allow retry if API call fails
            console.error('Auto-complete failed:', e);
        }
    }

    const handleMetadata = () => {
      const duration = video.duration;
      if (!duration) return;

      const savedProgress = lessonProgress?.videoTimestamp || 0;
      
      if (isCompleted) {
        video.currentTime = 0;
        return;
      }

      if (savedProgress >= duration - 5) {
        video.currentTime = 0;
      } else if (savedProgress) {
        video.currentTime = savedProgress;
      }
    };
  
    const handlePlay = () => { isPlaying = true; };
    const handlePause = () => { isPlaying = false; };
  
    const saveVideoTimestamp = () => {
      if (!video || isCompleted || !isPlaying) return;
      const currentLessonId = `${courseId}_${slugify(lesson.title)}`;
      markLessonProgress(user.uid, courseId, currentLessonId, 'view', video.currentTime);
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
        !hasAutoCompleted &&
        isFirstAttempt &&
        shouldComplete(watchedSeconds, duration)
      ) {
        markCompletedSafely(watchedSeconds);
      }
    };

    const handleEnded = () => {
        if (hasAutoCompleted || !isFirstAttempt) return;
        // Mark as complete when video ends, regardless of watched percentage
        // This handles cases where user seeks forward
        markCompletedSafely(video.duration);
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
  }, [lesson, user, courseId, lessonSlug, isCompleted, lessonProgress, toast, allProgress]);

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
      case 'quiz':
        return <HelpCircle className="h-5 w-5 mr-3 text-primary" />;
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
        case 'quiz':
            return <QuizModule lesson={module} onComplete={handleQuizComplete} initialProgress={lessonProgress} />;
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
                <div className="space-y-6 pt-6 border-t">
                    {lesson.type !== 'quiz' && (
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
