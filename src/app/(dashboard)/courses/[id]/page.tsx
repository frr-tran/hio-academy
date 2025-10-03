'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course, Module, checkEnrollment, withdrawFromCourse, getLessonProgressForCourse, LessonProgress, markLessonProgress } from '@/lib/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, ArrowLeft, Lock, LogOut, CheckCircle, Circle, ChevronRight, Award, HelpCircle } from 'lucide-react';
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

  useEffect(() => {
    const fetchCourseData = async () => {
      if (!user || !id) return;

      setLoading(true);
      try {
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
    };
    
    if (!authLoading) {
        fetchCourseData();
    }
  }, [id, user, authLoading, router]);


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
      case 'quiz':
        return <HelpCircle className="h-5 w-5 mr-3 text-primary" />;
      default:
        return null;
    }
  }
  
  const completedModules = course ? course.modules.filter(m => progress.get(`${course.id}_${slugify(m.title)}`)?.completed).length : 0;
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

                {progressPercentage === 100 && (
                  <div className="my-6 p-4 bg-green-100 dark:bg-green-900/50 border border-green-200 dark:border-green-800 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center">
                            <Award className="h-8 w-8 text-green-600 dark:text-green-400 mr-4" />
                            <div>
                                <h4 className="font-bold text-green-800 dark:text-green-200">Congratulations!</h4>
                                <p className="text-sm text-green-700 dark:text-green-300">You have completed this course.</p>
                            </div>
                        </div>
                        <Button asChild className="bg-green-600 hover:bg-green-700 text-white flex-shrink-0">
                            <Link href={`/courses/${id}/certificate`}>
                                <Award className="mr-2 h-4 w-4" />
                                Get Certificate
                            </Link>
                        </Button>
                    </div>
                )}
                
                <h3 className="text-2xl font-semibold mb-4 border-t pt-6">Course Content</h3>
                <div className="border rounded-md">
                    <ul className="divide-y">
                        {course.modules.map((module, index) => {
                            const lessonId = `${course.id}_${slugify(module.title)}`;
                            const isCompleted = progress.get(lessonId)?.completed || false;
                            return (
                                <li key={index} className="transition-colors hover:bg-muted/50">
                                    <Link href={`/courses/${course.id}/lessons/${slugify(module.title)}`} className="flex items-center p-4">
                                        {isCompleted ? <CheckCircle className="h-5 w-5 mr-4 text-green-500" /> : <Circle className="h-5 w-5 mr-4 text-muted-foreground" />}
                                        <div className="flex-1">
                                            <div className="flex items-center">
                                                {renderModuleIcon(module.type)}
                                                <span className={cn('font-medium', isCompleted && 'line-through text-muted-foreground')}>
                                                    {`Module ${index + 1}: ${module.title}`}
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
            </CardContent>
        </Card>
    </div>
  );
}
