'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course, Module, checkEnrollment, withdrawFromCourse, toggleLessonCompleted, getLessonProgressForCourse, LessonProgress } from '@/lib/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, ArrowLeft, Lock, LogOut, CheckCircle, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';
import { Checkbox } from '@/components/ui/checkbox';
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
import { cn } from '@/lib/utils';

export default function CourseViewerPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const id = params.id as string;
  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [progress, setProgress] = useState<Map<string, LessonProgress>>(new Map());

  const fetchCourseData = useCallback(async () => {
    if (!user || !id) return;

    try {
      setLoading(true);
      const enrolled = await checkEnrollment(user.uid, id);
      setIsEnrolled(enrolled);

      if (enrolled) {
          const [fetchedCourse, lessonProgress] = await Promise.all([
            getCourseById(id),
            getLessonProgressForCourse(user.uid, id)
          ]);
          
          if (fetchedCourse) {
            setCourse(fetchedCourse);
            setProgress(lessonProgress);
          } else {
              router.replace('/courses');
          }
      }
    } catch (error) {
      console.error('Failed to fetch course or enrollment status:', error);
    } finally {
      setLoading(false);
    }
  }, [id, user, router]);


  useEffect(() => {
    if (!authLoading) {
        fetchCourseData();
    }
  }, [id, user, authLoading, fetchCourseData]);

  const handleToggleLesson = async (moduleId: string, completed: boolean) => {
    if (!user || !course) return;

    // Optimistically update UI
    const updatedProgress = new Map(progress);
    const lessonId = `${course.id}_${moduleId}`;
    const currentLessonProgress = updatedProgress.get(lessonId) || { completed: !completed, updatedAt: new Date() };
    updatedProgress.set(lessonId, { ...currentLessonProgress, completed });
    setProgress(updatedProgress);

    try {
      await toggleLessonCompleted(user.uid, course.id, moduleId, completed);
    } catch (error) {
       console.error('Failed to update progress', error);
       toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to update your progress.',
       });
       // Revert optimistic update on error
       setProgress(progress);
    }
  };


  const handleWithdraw = async () => {
    if (!user) return;
    try {
        await withdrawFromCourse(user.uid, id);
        toast({
            title: "Withdrawn",
            description: "You have successfully withdrawn from the course.",
        });
        router.push('/courses');
    } catch (error) {
        console.error("Withdrawal failed:", error);
        toast({
            variant: "destructive",
            title: "Withdrawal Failed",
            description: "Could not withdraw from the course.",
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
                    <video controls src={module.fileUrl} className="w-full h-full rounded-lg bg-black">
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
  
  const completedModules = course ? course.modules.filter(m => progress.get(`${course.id}_${m.title}`)?.completed).length : 0;
  const totalModules = course ? course.modules.length : 0;
  const progressPercentage = totalModules > 0 ? (completedModules / totalModules) * 100 : 0;


  if (loading || authLoading) {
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

  if (!isEnrolled) {
    return (
      <div className="text-center max-w-4xl mx-auto">
         <Card className="flex flex-col items-center justify-center p-8 text-center">
            <Lock className="w-16 h-16 text-primary mb-4" />
            <CardTitle className="text-2xl mb-2">Access Denied</CardTitle>
            <CardDescription className="mb-6">You must enroll in this course to view its content.</CardDescription>
            <Button onClick={() => router.push('/courses')}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Courses
            </Button>
        </Card>
      </div>
    );
  }
  
  if (!course) {
    return (
        <div className="text-center">
          <p>Course not found.</p>
          <Button onClick={() => router.push('/courses')} className="mt-4">
              Back to Courses
          </Button>
        </div>
      );
  }

  return (
    <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-4">
            <Button variant="ghost" onClick={() => router.push('/courses')}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to All Courses
            </Button>

            <AlertDialog>
                <AlertDialogTrigger asChild>
                    <Button variant="destructive">
                        <LogOut className="mr-2 h-4 w-4" /> Withdraw
                    </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader>
                    <AlertDialogTitle>Are you sure you want to withdraw?</AlertDialogTitle>
                    <AlertDialogDescription>
                        You will lose access to this course content. You can enroll again later if you wish.
                    </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={handleWithdraw}
                        className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                    >
                        Withdraw
                    </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>

        <Card className="overflow-hidden">
            {course.videoUrl && (
                <div className="aspect-video w-full bg-black">
                    <video controls src={course.videoUrl} className="w-full h-full object-contain">
                        Your browser does not support the video tag.
                    </video>
                </div>
            )}
            <CardHeader>
                <Badge variant={getLevelVariant(course.level)} className="capitalize w-fit mb-2">{course.level}</Badge>
                <CardTitle className="text-4xl font-bold font-headline">{course.title}</CardTitle>
                <CardDescription className="text-lg">{course.description}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="mb-6 space-y-2">
                    <div className="flex justify-between items-center text-sm text-muted-foreground">
                        <span>Course Progress</span>
                        <span>{completedModules} / {totalModules} Modules</span>
                    </div>
                    <Progress value={progressPercentage} className="w-full" />
                </div>
                
                <h3 className="text-2xl font-semibold mb-4 border-t pt-6">Course Content</h3>
                <Accordion type="single" collapsible className="w-full">
                    {course.modules.map((module, index) => {
                        const lessonId = `${course.id}_${module.title}`;
                        const isCompleted = progress.get(lessonId)?.completed || false;
                        return (
                        <AccordionItem value={`item-${index}`} key={index}>
                            <AccordionTrigger className="text-lg hover:no-underline">
                                <div className="flex items-center flex-1">
                                    {renderModuleIcon(module.type)}
                                    <span className={cn('transition-all', isCompleted && 'line-through text-muted-foreground')}>
                                        {`Module ${index + 1}: ${module.title}`}
                                    </span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-4 bg-muted/50 rounded-md space-y-4">
                                {renderModuleContent(module)}
                                <div className="flex items-center space-x-2 pt-4 border-t">
                                    <Checkbox 
                                        id={`module-${index}`} 
                                        checked={isCompleted}
                                        onCheckedChange={(checked) => handleToggleLesson(module.title, !!checked)}
                                    />
                                    <label
                                        htmlFor={`module-${index}`}
                                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                    >
                                        Mark as completed
                                    </label>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    )})}
                </Accordion>
            </CardContent>
        </Card>
    </div>
  );
}
