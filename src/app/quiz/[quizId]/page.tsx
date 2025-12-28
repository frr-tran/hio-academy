

'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/hooks/use-translation';
import { useToast } from '@/hooks/use-toast';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, Award, FileQuestion, Clock, CheckCircle, XCircle, RefreshCw, BookOpen, Upload, Check, X, Calendar, ArrowRight, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { getQuizByIdViaFunction, submitQuizViaFunction, checkAndEnrollUserAfterSubmission } from '@/firebase/quizzes';
import type { Quiz, QuizSubmission, QuizQuestion } from '@/models/quiz';
import { getCourseById } from '@/firebase/courses';
import { getCourseFlowById } from '@/firebase/course-flows';
import { Timestamp, doc, onSnapshot } from 'firebase/firestore';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { uploadFile } from '@/firebase/storage';
import { Progress } from '@/components/ui/progress';
import { initializeFirebase } from '@/firebase';
import { cn } from '@/lib/utils';
import { getFunctions, httpsCallable } from 'firebase/functions';


const quizFormSchema = z.object({
  answers: z.record(z.any()),
});

type QuizFormValues = z.infer<typeof quizFormSchema>;

const SubmissionResult = ({ 
    quiz, 
    submission, 
    courseId, 
    onRetry,
    triggerType
}: { 
    quiz: Quiz, 
    submission: QuizSubmission, 
    courseId: string | null, 
    onRetry: () => void,
    triggerType: 'before-enroll' | 'after-learning' | null
}) => {
    const { t, language } = useTranslation();
    const { user, fetchEnrolledCourses } = useAuth();
    const [nextAction, setNextAction] = useState<any | null>(null);
    const [isCheckingNextStep, setIsCheckingNextStep] = useState(false);
    const [isEnrolled, setIsEnrolled] = useState(false);
    const router = useRouter();


    useEffect(() => {
        const checkNextStep = async () => {
            if (!user || !courseId || (submission.status !== 'approved' && submission.status !== 'auto-passed')) {
                return;
            }

            setIsCheckingNextStep(true);
            try {
                const result = await checkAndEnrollUserAfterSubmission(user.uid, courseId);
                if (result.status === 'enrolled') {
                    setIsEnrolled(true);
                    await fetchEnrolledCourses(); // Refresh auth context
                } else if (result.status === 'pending' && result.nextAction) {
                    setNextAction(result.nextAction);
                }
            } catch (error) {
                console.error("Error checking for next step:", error);
            } finally {
                setIsCheckingNextStep(false);
            }
        };

        checkNextStep();
    }, [submission.status, user, courseId, fetchEnrolledCourses]);


    const getBilingualValue = (field: any) => {
        if (!field) return '';
        if (typeof field === 'string') return field;
        if (typeof field === 'object' && field !== null) {
          return field[language] || field.vi;
        }
        return '';
    };

    const questionsWithAnswers = quiz.questions.filter(q => q.hasCorrectAnswer !== false);
    const totalGradable = questionsWithAnswers.length;

    const correctCount = submission.correctCount ?? 0;
    const score = submission.score ?? (totalGradable > 0 ? (correctCount / totalGradable) * 100 : 100);

    const getStatusInfo = (status: QuizSubmission['status']) => {
        switch (status) {
            case 'approved':
            case 'auto-passed':
                return { 
                    icon: <CheckCircle className="h-12 w-12 text-green-500"/>, 
                    title: t('quiz_passed_title'),
                    desc: `${t('you_scored_count', { correct: correctCount, total: totalGradable })} (${score.toFixed(0)}%)`,
                    variant: 'default'
                };
            case 'rejected':
                return { 
                    icon: <XCircle className="h-12 w-12 text-destructive"/>, 
                    title: t('submission_failed'),
                    desc: `${t('you_scored_count', { correct: correctCount, total: totalGradable })} (${score.toFixed(0)}%)`,
                    variant: 'destructive'
                };
            case 'pending-approval':
            default:
                return { 
                    icon: <Clock className="h-12 w-12 text-yellow-500"/>, 
                    title: t('submission_pending'),
                    desc: t('submission_pending_desc'),
                    variant: 'secondary'
                };
        }
    };
    
    const isVideoUrl = (text: any): text is string => {
        return typeof text === 'string' && text.includes('firebasestorage.googleapis.com');
    };

    const info = getStatusInfo(submission.status);
    const isPassed = submission.status === 'approved' || submission.status === 'auto-passed';
    const isRejected = submission.status === 'rejected';

    const handleNextActionClick = () => {
        if (!nextAction || !courseId) return;

        if (nextAction.type === 'book-appointment') {
            router.push(`/appointment/book?courseId=${courseId}`);
        } else if (nextAction.type === 'popup-display') {
            // This case requires triggering a dialog, which needs state management lift-up
            // For now, we can log it or show a toast.
            alert('Next action is to display a popup. This functionality needs to be implemented.');
        }
    };

    const renderPrimaryButton = () => {
        if (isCheckingNextStep) {
            return <Button className="w-full" disabled><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Checking next step...</Button>
        }
        
        if (isEnrolled && triggerType === 'before-enroll') {
             return (
                 <Button asChild className="w-full">
                    <Link href={`/courses/${courseId}`}>
                       <BookOpen className="mr-2 h-4 w-4" />
                       {t('go_to_course')}
                    </Link>
                </Button>
            );
        }

        if (nextAction && nextAction.type) {
             let buttonText = t('go_to_next_step');
             let buttonIcon: React.ReactNode = <ArrowRight className="mr-2 h-4 w-4" />;
             
             if (nextAction.type === 'quiz' && nextAction.config?.quizId) {
                 const link = `/quiz/${nextAction.config.quizId}?courseId=${courseId}`;
                 return (
                    <Button asChild className="w-full">
                        <Link href={link}>
                            {buttonIcon}
                            {buttonText}
                        </Link>
                    </Button>
                 )
             }
             if (nextAction.type === 'book-appointment') {
                buttonText = "Đặt lịch hẹn";
                buttonIcon = <Calendar className="mr-2 h-4 w-4" />;
             }
             
             return (
                <Button className="w-full" onClick={handleNextActionClick}>
                    {buttonIcon}
                    {buttonText}
                </Button>
             )
        }
        
        if (isPassed && triggerType === 'after-learning' && !nextAction) {
            return (
                <Button asChild className="w-full">
                    <Link href={`/courses/${courseId}/certificate`}>
                        <Award className="mr-2 h-4 w-4" />
                        {t('get_your_certificate')}
                    </Link>
                </Button>
            );
        }
        
        return null;
    }


    return (
        <Card className="max-w-2xl mx-auto">
            <CardHeader className="text-center">
                <div className="mx-auto w-fit p-4 rounded-full bg-muted mb-4">
                    {info.icon}
                </div>
                <CardTitle className="text-2xl">{info.title}</CardTitle>
                <CardDescription>{info.desc}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <h4 className="font-semibold">{t('your_answers')}:</h4>
                     {quiz.questions.map((q, qIndex) => {
                        const submissionAnswer = submission.answers.find(a => getBilingualValue(a.questionText) === getBilingualValue(q.text));
                        const userAnswer = submissionAnswer?.answer;

                        let isCorrect = false;
                        if (q.type === 'single-choice' && q.options) {
                            const userAnswerIndex = parseInt(userAnswer, 10);
                            isCorrect = userAnswerIndex === q.options.findIndex(opt => opt.isCorrect);
                        }
                        
                        const hasCorrectAnswer = q.hasCorrectAnswer !== false;

                        return (
                            <div key={qIndex} className="p-3 border rounded-md">
                                <p className="font-medium text-sm">{qIndex + 1}. {getBilingualValue(q.text)}</p>
                                <div className="mt-2 space-y-2">
                                    {q.type === 'single-choice' && q.options ? (
                                        q.options.map((option, oIndex) => {
                                            const isUserAnswer = oIndex === parseInt(userAnswer, 10);
                                            const isCorrectAnswer = option.isCorrect;
                                            return (
                                                 <div key={oIndex} className={cn(
                                                    "flex items-center gap-3 p-2 rounded-md border",
                                                    isUserAnswer && !isCorrect && "bg-red-100 border-red-300 dark:bg-red-900/30 dark:border-red-700",
                                                    isCorrectAnswer && "bg-green-100 border-green-300 dark:bg-green-900/30 dark:border-green-700"
                                                )}>
                                                    {isUserAnswer && !isCorrect && <X className="h-5 w-5 text-red-600 flex-shrink-0" />}
                                                    {isCorrectAnswer && <Check className="h-5 w-5 text-green-600 flex-shrink-0" />}
                                                    {!isUserAnswer && !isCorrectAnswer && <div className="h-5 w-5 flex-shrink-0" />}
                                                    <span className="text-sm">{getBilingualValue(option.text)}</span>
                                                </div>
                                            )
                                        })
                                    ) : isVideoUrl(userAnswer) ? (
                                         <div className="aspect-video w-full rounded-md overflow-hidden bg-black">
                                            <video controls src={userAnswer} className="w-full h-full">
                                                Your browser does not support the video tag.
                                            </video>
                                        </div>
                                    ) : typeof userAnswer === 'object' && userAnswer !== null ? (
                                        <p>{Object.keys(userAnswer).filter(k => userAnswer[k] === true).map(k => t('option_selected', {index: parseInt(k) + 1})).join(', ')}</p>
                                    ) : (
                                        <p className="whitespace-pre-wrap p-2 bg-muted/50 rounded">{userAnswer}</p>
                                    )}
                                </div>
                                {hasCorrectAnswer && !isCorrect && q.explanation && (
                                     <div className="mt-3 text-xs p-2 bg-muted rounded-md">
                                        <strong>{t('quiz_explanation_label')}:</strong> {getBilingualValue(q.explanation)}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            </CardContent>
            <CardFooter className="flex-col gap-4">
                {renderPrimaryButton()}

                {isRejected && (
                    <Button onClick={onRetry} className="w-full">
                         <RefreshCw className="mr-2 h-4 w-4" />
                         {t('retry')}
                    </Button>
                )}

                 <Button asChild variant="outline" className="w-full">
                    <Link href={`/courses/${courseId}`}>{t('back_to_course')}</Link>
                </Button>
            </CardFooter>
      </Card>
    )
}

export default function StandaloneQuizPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const { user, loading: authLoading, fetchEnrolledCourses } = useAuth();
  const { t, language } = useTranslation();
  const { toast } = useToast();
  
  const quizId = params.quizId as string;
  const courseId = searchParams.get('courseId');

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [existingSubmission, setExistingSubmission] = useState<QuizSubmission | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [triggerType, setTriggerType] = useState<'before-enroll' | 'after-learning' | null>(null);
  const [videoFiles, setVideoFiles] = useState<Record<string, File | null>>({});
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  
  const form = useForm<QuizFormValues>({
    resolver: zodResolver(quizFormSchema),
    defaultValues: { answers: {} },
  });

  const getBilingualValue = (field: any) => {
    if (!field) return '';
    if (typeof field === 'string') return field;
    if (typeof field === 'object' && field !== null) {
      return field[language] || field.vi;
    }
    return '';
  };

  useEffect(() => {
    if (!quizId || !user) {
        if (!authLoading) router.push('/login');
        return;
    }

    let unsubscribe: () => void = () => {};

    async function fetchAndListen() {
        setLoading(true);
        setLoadError(null);
        try {
            const { firestore } = initializeFirebase();
            const submissionRef = doc(firestore, 'quizSubmissions', `${user!.uid}_${quizId}`);
            
            unsubscribe = onSnapshot(submissionRef, (docSnap) => {
                if (docSnap.exists()) {
                    const updatedData = docSnap.data();
                    setExistingSubmission({ 
                        id: docSnap.id, 
                        ...updatedData,
                        submittedAt: (updatedData.submittedAt as Timestamp)?.toDate ? (updatedData.submittedAt as Timestamp).toDate() : new Date(),
                     } as QuizSubmission);
                } else {
                    setExistingSubmission(null);
                }
            }, (error) => {
                console.error("Error listening to submission:", error);
            });

            const result = await getQuizByIdViaFunction(quizId);
            if (!result || !result.quiz) throw new Error(t('quiz_not_found_or_no_access'));
            
            setQuiz(result.quiz);

            if (courseId) {
                const courseData = await getCourseById(courseId);
                if (courseData?.courseFlowId) {
                    const flowData = await getCourseFlowById(courseData.courseFlowId);
                    const relevantTrigger = flowData?.triggerGroups.find(tg => tg.actions.some(a => a.type === 'quiz' && a.config?.quizId === quizId));
                    if (relevantTrigger) {
                        setTriggerType(relevantTrigger.triggerType as 'before-enroll' | 'after-learning');
                    }
                }
            }
        } catch (error: any) {
            console.error(t('quiz_load_error_log'), error);
            const errorMessage = error.message || t('quiz_load_error_toast');
            setLoadError(errorMessage);
            toast({ variant: 'destructive', title: t('error'), description: errorMessage });
        } finally {
            setLoading(false);
        }
    }

    fetchAndListen();

    return () => unsubscribe();
}, [quizId, user, authLoading, router, t, toast, courseId]);


  const handleVideoFileChange = (qIndex: number, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
        setVideoFiles(prev => ({...prev, [qIndex]: file}));
    }
  };

  const onSubmit = async (data: QuizFormValues) => {
    if (!quiz || !user) return;
    setIsSubmitting(true);
    setUploadProgress({});

    const finalAnswers = { ...data.answers };

    try {
        for (const qIndexStr in videoFiles) {
            const qIndex = parseInt(qIndexStr);
            const file = videoFiles[qIndex];
            if (file) {
                const url = await uploadFile(file, `quiz_submissions/${user.uid}`, (progress) => {
                    setUploadProgress(prev => ({...prev, [qIndex]: progress}));
                });
                finalAnswers[qIndex] = url;
            }
        }

        await submitQuizViaFunction(quizId, finalAnswers, courseId);
        
        toast({ title: t('submission_submitted_title'), description: t('submission_submitted_desc') });

        // No need to set state here, onSnapshot will handle it.
        // We can just refresh the page for simplicity as requested previously.
        router.refresh();

    } catch(error: any) {
        console.error(t('submission_error_log'), error);
        toast({ variant: 'destructive', title: t('submission_failed_title'), description: error.message || t('submission_error_generic') });
    }
    
    setIsSubmitting(false);
  };
  
  if (loading || authLoading) {
    return (
        <Card className="max-w-2xl mx-auto">
            <CardHeader><Skeleton className="h-8 w-3/4" /></CardHeader>
            <CardContent className="space-y-4">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-10 w-full" />
            </CardContent>
        </Card>
    );
  }

  if (loadError) {
    return (
        <Card className="max-w-2xl mx-auto">
            <CardHeader>
                <CardTitle className="text-destructive">{t('error')}</CardTitle>
                <CardDescription>{loadError}</CardDescription>
            </CardHeader>
             <CardFooter>
                 <Button asChild variant="outline" className="w-full">
                    <Link href="/courses">{t('back_to_courses')}</Link>
                </Button>
            </CardFooter>
        </Card>
    )
  }

  if (!quiz) return null;

  if (existingSubmission) {
     return (
        <div>
            <Button variant="ghost" onClick={() => router.back()} className="mb-2">
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('go_back')}
            </Button>
            <SubmissionResult 
                quiz={quiz} 
                submission={existingSubmission} 
                courseId={courseId} 
                triggerType={triggerType}
                onRetry={() => {
                    setExistingSubmission(null);
                    setVideoFiles({});
                    form.reset({ answers: {} });
                }}
            />
        </div>
     );
  }

  return (
    <div>
        <Button variant="ghost" onClick={() => router.back()} className="mb-2">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t('go_back')}
        </Button>
        <Card className="max-w-2xl mx-auto">
        <CardHeader>
            <CardTitle>{getBilingualValue(quiz.title)}</CardTitle>
            <CardDescription>{getBilingualValue(quiz.description) || t('quiz_default_desc')}</CardDescription>
        </CardHeader>
        <CardContent>
            <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                {quiz.questions?.map((q, qIndex) => (
                <FormField
                    key={qIndex}
                    control={form.control}
                    name={`answers.${qIndex}`}
                    render={({ field }) => (
                    <FormItem className="space-y-3 border p-4 rounded-lg">
                        <FormLabel className="font-semibold text-base">{qIndex + 1}. {getBilingualValue(q.text)}</FormLabel>
                        <FormControl>
                            {q.type === 'single-choice' && q.options ? (
                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex flex-col space-y-2">
                                    {q.options.map((option, oIndex) => (
                                    <FormItem key={oIndex} className="flex items-center space-x-3 space-y-0 p-3 rounded-md border border-transparent has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-all">
                                        <FormControl><RadioGroupItem value={String(oIndex)} /></FormControl>
                                        <FormLabel className="font-normal cursor-pointer w-full">{getBilingualValue(option.text)}</FormLabel>
                                    </FormItem>
                                    ))}
                                </RadioGroup>
                            ) : q.type === 'multiple-choice' && q.options ? (
                                <div className="flex flex-col space-y-2">
                                    {q.options.map((option, oIndex) => (
                                        <FormField
                                            key={oIndex}
                                            control={form.control}
                                            name={`answers.${qIndex}.${oIndex}`}
                                            render={({ field: checkField }) => (
                                                <FormItem className="flex items-center space-x-3 space-y-0 p-3 rounded-md border border-transparent has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-all">
                                                    <FormControl>
                                                        <Checkbox
                                                            checked={checkField.value}
                                                            onCheckedChange={checkField.onChange}
                                                        />
                                                    </FormControl>
                                                    <FormLabel className="font-normal cursor-pointer w-full">{getBilingualValue(option.text)}</FormLabel>
                                                </FormItem>
                                            )}
                                        />
                                    ))}
                                </div>
                            ) : q.type === 'text' ? (
                                <Input {...field} onChange={(e) => field.onChange(e.target.value)} value={field.value || ''} />
                            ) : q.type === 'textarea' ? (
                                <Textarea {...field} onChange={(e) => field.onChange(e.target.value)} value={field.value || ''} />
                            ) : q.type === 'video' ? (
                                <div className="space-y-2">
                                    <Input 
                                        type="file" 
                                        accept="video/*"
                                        className="hidden"
                                        ref={el => fileInputRefs.current[qIndex] = el}
                                        onChange={(e) => handleVideoFileChange(qIndex, e)}
                                    />
                                    <Button type="button" variant="outline" onClick={() => fileInputRefs.current[qIndex]?.click()}>
                                        <Upload className="mr-2 h-4 w-4" />
                                        {videoFiles[qIndex] ? t('change_video') : t('upload_video')}
                                    </Button>
                                    {videoFiles[qIndex] && <p className="text-sm text-muted-foreground">{t('selected_file', { fileName: videoFiles[qIndex]?.name })}</p>}
                                    {uploadProgress[qIndex] > 0 && <Progress value={uploadProgress[qIndex]} className="w-full" />}
                                </div>
                            ) : null}
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
                ))}
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('submit_quiz')}
                </Button>
            </form>
            </Form>
        </CardContent>
        </Card>
    </div>
  );
}


