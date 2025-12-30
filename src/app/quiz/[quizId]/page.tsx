'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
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
import { ArrowLeft, Loader2, Award, FileQuestion, Clock, CheckCircle, XCircle, RefreshCw, BookOpen, Upload, Check, X, Calendar, ArrowRight, ExternalLink, PanelTopOpen, Baseline, CheckSquare, TextCursor, Video, Phone, Mail, GripVertical, PlusCircle, Trash2, FolderPlus } from 'lucide-react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


const quizFormSchema = z.object({
  answers: z.record(z.any()),
});

type QuizFormValues = z.infer<typeof quizFormSchema>;

const getBilingualValueStatic = (field: any, lang: 'vi' | 'en') => {
    if (!field) return '';
    if (typeof field === 'string') return field;
    if (typeof field === 'object' && field !== null) {
      return field[lang] || field.vi;
    }
    return '';
};

// --- DEBUG COMPONENT ---
const FormDebugPanel = ({ form, debugLog }: { form: any, debugLog: string[] }) => {
    const watchedAnswers = form.watch('answers');

    return (
        <Card className="mt-8 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
            <CardHeader>
                <CardTitle className="text-red-700 dark:text-red-300">Debug Panel</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                <div>
                    <h4 className="font-semibold">Live Form Values (`answers` object):</h4>
                    <pre className="mt-2 p-2 bg-white dark:bg-black/50 rounded-md text-xs whitespace-pre-wrap">
                        {JSON.stringify(watchedAnswers, null, 2)}
                    </pre>
                </div>
                <div>
                    <h4 className="font-semibold">Event Log:</h4>
                    <div className="mt-2 p-2 bg-white dark:bg-black/50 rounded-md max-h-48 overflow-y-auto">
                        {debugLog.map((log, index) => (
                            <p key={index} className="text-xs font-mono border-b py-1">{log}</p>
                        ))}
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}


const SubmissionResult = ({ 
    quiz, 
    submission, 
    courseId, 
    onRetry,
    triggerType,
    flowResult
}: { 
    quiz: Quiz, 
    submission: QuizSubmission, 
    courseId: string | null, 
    onRetry: () => void,
    triggerType: 'before-enroll' | 'after-learning' | null,
    flowResult?: { status: string, message: string, nextAction?: any } | null;
}) => {
    const { t, language } = useTranslation();
    const { user, fetchEnrolledCourses } = useAuth();
    const router = useRouter();

    const [isCheckingNextStep, setIsCheckingNextStep] = useState(false);

    // Derivations from props
    const isPassed = submission.status === 'approved' || submission.status === 'auto-passed';
    const isEnrolled = flowResult?.status === 'enrolled';
    const nextAction = isPassed ? flowResult?.nextAction : null;

    useEffect(() => {
        if (isEnrolled && triggerType === 'before-enroll') {
             fetchEnrolledCourses();
        }
    }, [isEnrolled, triggerType, fetchEnrolledCourses]);


    const getBilingualValue = (field: any) => {
        return getBilingualValueStatic(field, language);
    };

    const allQuestions = [...(quiz.questions || []), ...(quiz.groups || []).flatMap(g => g.questions)];
    const questionsWithAnswers = allQuestions.filter(q => q.hasCorrectAnswer !== false);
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
    const isRejected = submission.status === 'rejected';

    const handleNextActionClick = () => {
        if (!nextAction || !courseId) return;

        let path = '#';
        if (nextAction.type === 'quiz' && nextAction.config?.quizId) {
            path = `/quiz/${nextAction.config.quizId}?courseId=${courseId}&triggerType=${nextAction.triggerType}`;
        } else if (nextAction.type === 'book-appointment') {
            path = `/appointment/book?courseId=${courseId}&triggerType=${nextAction.triggerType}`;
        } else if (nextAction.type === 'popup-display' && nextAction.config?.popupId) {
            path = `/courses/${courseId}?showPopup=${nextAction.config.popupId}`;
        }
        router.push(path);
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

        if (isPassed && nextAction?.type) {
             let buttonText = t('go_to_next_step');
             let buttonIcon: React.ReactNode = <ArrowRight className="mr-2 h-4 w-4" />;
             
             if (nextAction.type === 'book-appointment') {
                buttonText = t('appointment_book_title');
                buttonIcon = <Calendar className="mr-2 h-4 w-4" />;
             } else if (nextAction.type === 'quiz') {
                buttonText = t('start_final_quiz');
                buttonIcon = <FileQuestion className="mr-2 h-4 w-4" />;
             } else if (nextAction.type === 'popup-display') {
                 buttonText = t('req_dialog_view_popup');
                 buttonIcon = <PanelTopOpen className="mr-2 h-4 w-4" />;
             }
             
             return (
                <Button className="w-full" onClick={handleNextActionClick}>
                    {buttonIcon}
                    {buttonText}
                </Button>
             )
        }
        
        if (isPassed && !nextAction) {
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
                     {allQuestions.map((q, qIndex) => {
                        const submissionAnswer = submission.answers.find(a => a.questionId === q.id);
                        const userAnswer = submissionAnswer?.answer;

                        let isCorrect = false;
                        if (q.type === 'single-choice' && q.options) {
                            const userAnswerIndex = parseInt(userAnswer, 10);
                            isCorrect = userAnswerIndex === q.options.findIndex(opt => opt.isCorrect);
                        }
                        
                        const hasCorrectAnswer = q.hasCorrectAnswer !== false;

                        return (
                            <div key={q.id || qIndex} className="p-3 border rounded-md">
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
                                        <p className="whitespace-pre-wrap p-2 bg-muted/50 rounded">{userAnswer || <span className="italic text-muted-foreground">Chưa trả lời</span>}</p>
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

function QuestionRenderer({ form, question, qIndex, groupIndex, addLog }: { form: any, question: QuizQuestion, qIndex: number, groupIndex?: number, addLog: (log: string) => void }) {
    const { t } = useTranslation();
    const videoInputRef = useRef<HTMLInputElement | null>(null);
    const { language } = useTranslation();
    
    const [videoFile, setVideoFile] = useState<{ file: File | null, name: string | null }>({ file: null, name: null });
    const [uploadProgress, setUploadProgress] = useState(0);

    const getBilingualValue = (field: any) => {
        return getBilingualValueStatic(field, language);
    };

    const handleVideoFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            setVideoFile({ file, name: file.name });
        }
    };
    
    const fieldName = `answers.${question.id}`;

    useEffect(() => {
        const currentValue = form.getValues(fieldName);
        if (typeof currentValue === 'undefined') {
            addLog(`Initializing field: ${fieldName}`);
            let defaultValue: any = '';
            if (question.type === 'multiple-choice') {
                defaultValue = {};
            }
            form.setValue(fieldName, defaultValue, { shouldDirty: false });
        }
    }, [form, question, fieldName, addLog]);

    return (
        <FormField
            key={question.id}
            control={form.control}
            name={fieldName}
            render={({ field }) => (
                <FormItem className="space-y-3 border p-4 rounded-lg bg-card">
                    <FormLabel className="font-semibold text-base">
                        {groupIndex !== undefined ? `${groupIndex + 1}.` : ''}{qIndex + 1}. {getBilingualValue(question.text)}
                    </FormLabel>
                    <FormControl>
                        {question.type === 'single-choice' && question.options ? (
                            <RadioGroup
                                value={field.value ?? ''} // CONTROLLED
                                onValueChange={(val) => field.onChange(val)}
                                className="flex flex-col space-y-2"
                            >
                                {question.options.map((option, oIndex) => (
                                    <FormItem key={oIndex} className="flex items-center space-x-3 space-y-0 p-3 rounded-md border border-transparent has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-all">
                                        <FormControl><RadioGroupItem value={String(oIndex)} /></FormControl>
                                        <FormLabel className="font-normal cursor-pointer w-full">{getBilingualValue(option.text)}</FormLabel>
                                    </FormItem>
                                ))}
                            </RadioGroup>
                        ) : question.type === 'multiple-choice' && question.options ? (
                             <div className="flex flex-col space-y-2">
                                {question.options.map((option, oIndex) => (
                                    <FormField
                                        key={oIndex}
                                        control={form.control}
                                        name={`${fieldName}.${oIndex}`}
                                        render={({ field: checkField }) => (
                                            <FormItem className="flex items-center space-x-3 space-y-0 p-3 rounded-md border border-transparent has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-all">
                                                <FormControl>
                                                    <Checkbox
                                                        checked={Boolean(checkField.value)}
                                                        onCheckedChange={(val) => checkField.onChange(Boolean(val))}
                                                    />
                                                </FormControl>
                                                <FormLabel className="font-normal cursor-pointer w-full">{getBilingualValue(option.text)}</FormLabel>
                                            </FormItem>
                                        )}
                                    />
                                ))}
                            </div>
                        ) : question.type === 'text' ? (
                            <Input {...field} onChange={(e) => field.onChange(e.target.value)} value={field.value || ''} />
                        ) : question.type === 'textarea' ? (
                            <Textarea {...field} onChange={(e) => field.onChange(e.target.value)} value={field.value || ''} />
                        ) : question.type === 'video' ? (
                             <div className="space-y-2">
                                <Input 
                                    type="file" 
                                    accept="video/*"
                                    className="hidden"
                                    ref={videoInputRef}
                                    onChange={(e) => handleVideoFileChange(e)}
                                />
                                <Button type="button" variant="outline" onClick={() => videoInputRef.current?.click()}>
                                    <Upload className="mr-2 h-4 w-4" />
                                    {videoFile.name ? t('change_video') : t('upload_video')}
                                </Button>
                                {videoFile.name && <p className="text-sm text-muted-foreground">{t('selected_file', { fileName: videoFile.name })}</p>}
                                {uploadProgress > 0 && <Progress value={uploadProgress} className="w-full" />}
                            </div>
                        ) : question.type === 'date' ? (
                            <Input type="date" {...field} onChange={(e) => field.onChange(e.target.value)} value={field.value || ''} />
                        ) : question.type === 'tel' ? (
                            <Input type="tel" {...field} onChange={(e) => field.onChange(e.target.value)} value={field.value || ''} />
                        ) : question.type === 'email' ? (
                            <Input type="email" {...field} onChange={(e) => field.onChange(e.target.value)} value={field.value || ''} />
                        ) : null}
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />
    );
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
  const [flowResult, setFlowResult] = useState<any | null>(null);
  
  // --- DEBUG STATE ---
  const [debugLog, setDebugLog] = useState<string[]>([]);
  const addLog = (log: string) => {
    setDebugLog(prev => [`[${new Date().toLocaleTimeString()}] ${log}`, ...prev]);
  };

  const form = useForm<QuizFormValues>({
    resolver: zodResolver(quizFormSchema),
    defaultValues: { answers: {} },
  });

    const { fields: questionFields, append: appendQuestion, remove: removeQuestion } = useFieldArray({
        control: form.control,
        name: "questions"
    });
    const { fields: groupFields, append: appendGroup, remove: removeGroup } = useFieldArray({
        control: form.control,
        name: "groups"
    });

  const getBilingualValue = (field: any) => {
    return getBilingualValueStatic(field, language);
  };

  useEffect(() => {
    addLog("Component mounted.");
    if (!quizId || !user) {
        if (!authLoading) router.push('/login');
        return;
    }

    const type = searchParams.get('triggerType');
    if (type === 'before-enroll' || type === 'after-learning') {
        setTriggerType(type);
    }

    let unsubscribe: () => void = () => {};

    async function fetchAndListen() {
        setLoading(true);
        addLog("Fetching quiz and submission data...");
        setLoadError(null);
        try {
            const { firestore } = initializeFirebase();
            const submissionRef = doc(firestore, 'quizSubmissions', `${user!.uid}_${quizId}`);
            
            unsubscribe = onSnapshot(submissionRef, (docSnap) => {
                if (docSnap.exists()) {
                    addLog("Submission snapshot received from Firestore listener.");
                    const updatedData = docSnap.data();
                    const submission = { 
                        id: docSnap.id, 
                        ...updatedData,
                        submittedAt: (updatedData.submittedAt as Timestamp)?.toDate ? (updatedData.submittedAt as Timestamp).toDate() : new Date(),
                     } as QuizSubmission;
                     setExistingSubmission(submission);
                }
            }, (error) => {
                addLog(`Firestore listener error: ${error.message}`);
                console.error("Error listening to submission:", error);
            });

            const result = await getQuizByIdViaFunction(quizId);
            if (!result || !result.quiz) throw new Error(t('quiz_not_found_or_no_access'));
            
            addLog(`Quiz data received for quizId: ${result.quiz.id}`);
            setQuiz(result.quiz);

            if (result.submission) {
                addLog(`Existing submission found for quizId: ${result.quiz.id}`);
                setExistingSubmission(result.submission);
            }

        } catch (error: any) {
            addLog(`CRITICAL ERROR during fetch: ${error.message}`);
            console.error(t('quiz_load_error_log'), error);
            const errorMessage = error.message || t('quiz_load_error_toast');
            setLoadError(errorMessage);
            toast({ variant: 'destructive', title: t('error'), description: errorMessage });
        } finally {
            setLoading(false);
        }
    }

    fetchAndListen();

    return () => {
      addLog("Component unmounting, unsubscribing listener.");
      unsubscribe();
    };
}, [quizId, user, authLoading, router, t, toast, courseId, searchParams]);

  useEffect(() => {
    if (!quiz) return;
    addLog("Quiz data loaded, resetting form with default values.");
    const allQuestions = [...(quiz.questions ?? []), ...(quiz.groups ?? []).flatMap(g => g.questions)];
    allQuestions.forEach(q => {
        const fieldName = `answers.${q.id}`;
        addLog(`Initializing field: ${fieldName}`);
        let defaultValue: any = '';
        if (q.type === 'multiple-choice') {
            defaultValue = {};
        }
        form.setValue(fieldName, defaultValue, { shouldDirty: false });
    });
  }, [quiz, form]);

const onSubmit = async (data: QuizFormValues) => {
    if (!quiz || !user) return;
    setIsSubmitting(true);
    addLog('--- SUBMIT START ---');
    addLog(`Form data on submit: ${JSON.stringify(data, null, 2)}`);

    const allQuestions = [...(quiz.questions || []), ...(quiz.groups || []).flatMap(g => g.questions)];
    const normalizedAnswers = allQuestions.reduce((acc, q) => {
        let answer = data.answers[q.id];
        if (q.type === 'multiple-choice' && typeof answer === 'object' && answer !== null) {
            const selected = Object.entries(answer)
                .filter(([, checked]) => checked)
                .map(([idx]) => Number(idx));
            acc[q.id] = selected;
        } else {
            acc[q.id] = answer ?? null;
        }
        return acc;
    }, {} as Record<string, any>);

    addLog(`Normalized answers for payload: ${JSON.stringify(normalizedAnswers, null, 2)}`);

    try {
        const result = await submitQuizViaFunction(quizId, normalizedAnswers, courseId, quiz);
        addLog(`Submit function returned. Result: ${JSON.stringify(result, null, 2)}`);
        
        toast({ title: t('submission_submitted_title'), description: t('submission_submitted_desc') });
        
        if (result.flowResult) {
            setFlowResult(result.flowResult);
        }

    } catch(error: any) {
        addLog(`SUBMIT FAILED: ${error.message}`);
        console.error(t('submission_error_log'), error);
        toast({ variant: 'destructive', title: t('submission_failed_title'), description: error.message || t('submission_error_generic') });
    }
    
    addLog('--- SUBMIT END ---');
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
                flowResult={flowResult}
                onRetry={() => {
                    addLog("Retrying quiz, resetting submission state.");
                    setExistingSubmission(null);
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
                {questionFields.map((q, qIndex) => (
                    <QuestionRenderer key={q.id || `q-${qIndex}`} form={form} question={q} qIndex={qIndex} addLog={addLog} />
                ))}

                {groupFields?.map((group, groupIndex) => (
                    <QuestionGroupEditor key={group.id} form={form} groupIndex={groupIndex} removeGroup={removeGroup} />
                ))}
                
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t('submit_quiz')}
                </Button>
            </form>
            </Form>
        </CardContent>
        </Card>
        <FormDebugPanel form={form} debugLog={debugLog} />
    </div>
  );
}

function QuestionGroupEditor({ form, groupIndex, removeGroup }: { form: any, groupIndex: number, removeGroup: (index: number) => void }) {
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: `groups.${groupIndex}.questions`
    });

    const handleAppendQuestion = () => {
        append(createDefaultQuestion());
    };

    return (
        <Card className="p-4 bg-muted/30">
            <CardContent className="p-0 space-y-4">
                <div className="flex items-center justify-between">
                    <FormField
                        control={form.control}
                        name={`groups.${groupIndex}.title.vi`}
                        render={({ field }) => (
                            <FormItem className="flex-1">
                                <FormLabel>Tiêu đề nhóm (VI)</FormLabel>
                                <FormControl><Input {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeGroup(groupIndex)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                </div>
                 <FormField
                    control={form.control}
                    name={`groups.${groupIndex}.title.en`}
                    render={({ field }) => (
                        <FormItem className="flex-1">
                            <FormLabel>Group Title (EN)</FormLabel>
                            <FormControl><Input {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <div className="pl-4 border-l-4 border-primary/20 space-y-4">
                    {fields.map((question, questionIndex) => (
                        <QuestionEditor key={question.id} form={form} questionIndex={questionIndex} removeQuestion={remove} isGrouped groupIndex={groupIndex}/>
                    ))}
                    <Button type="button" variant="ghost" size="sm" onClick={handleAppendQuestion}>
                        <PlusCircle className="mr-2 h-4 w-4" />Thêm câu hỏi vào nhóm
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}


function QuestionEditor({ form, questionIndex, removeQuestion, isGrouped, groupIndex }: { form: any, questionIndex: number, removeQuestion: (index: number) => void, isGrouped?: boolean, groupIndex?: number }) {
    const questionPath = isGrouped ? `groups.${groupIndex}.questions.${questionIndex}` : `questions.${questionIndex}`;

    return (
        <div className="rounded-lg border p-4 space-y-4 relative bg-background">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
                    <span className="font-semibold">Câu hỏi {questionIndex + 1}</span>
                </div>
                <div className="flex items-center gap-2">
                    <FormField
                        control={form.control}
                        name={`${questionPath}.type`}
                        render={({ field }) => (
                            <Select onValueChange={(value) => {
                                field.onChange(value);
                                const currentQuestion = form.getValues(questionPath);
                                const newOptions = (value === 'single-choice' || value === 'multiple-choice') ? [{ text: {vi: '', en: ''}, isCorrect: false}] : [];
                                form.setValue(`${questionPath}.options`, newOptions);
                            }} defaultValue={field.value}>
                                <FormControl>
                                    <SelectTrigger className="w-[180px]">
                                        <SelectValue placeholder="Chọn loại câu hỏi..." />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    <SelectItem value="single-choice"><Baseline className="inline-block mr-2 h-4 w-4" />Lựa chọn đơn</SelectItem>
                                    <SelectItem value="multiple-choice"><CheckSquare className="inline-block mr-2 h-4 w-4" />Nhiều lựa chọn</SelectItem>
                                    <SelectItem value="text"><TextCursor className="inline-block mr-2 h-4 w-4" />Văn bản ngắn</SelectItem>
                                    <SelectItem value="textarea"><FileText className="inline-block mr-2 h-4 w-4" />Văn bản dài</SelectItem>
                                    <SelectItem value="video"><Video className="inline-block mr-2 h-4 w-4" />Video</SelectItem>
                                    <SelectItem value="date"><Calendar className="inline-block mr-2 h-4 w-4" />Ngày sinh</SelectItem>
                                    <SelectItem value="tel"><Phone className="inline-block mr-2 h-4 w-4" />Số điện thoại</SelectItem>
                                    <SelectItem value="email"><Mail className="inline-block mr-2 h-4 w-4" />Email</SelectItem>
                                </SelectContent>
                            </Select>
                        )}
                        />
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeQuestion(questionIndex)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
            </div>

            <Tabs defaultValue="vi" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                    <TabsTrigger value="en">English</TabsTrigger>
                </TabsList>
                <TabsContent value="vi" className="mt-4 space-y-4">
                    <QuestionContentEditor form={form} questionPath={questionPath} lang="vi" />
                </TabsContent>
                <TabsContent value="en" className="mt-4 space-y-4">
                    <QuestionContentEditor form={form} questionPath={questionPath} lang="en" />
                </TabsContent>
            </Tabs>
        </div>
    );
}

function QuestionContentEditor({ form, questionPath, lang }: { form: any, questionPath: string, lang: 'vi' | 'en' }) {
    const questionType = useWatch({ control: form.control, name: `${questionPath}.type` });
    const { fields, append, remove } = useFieldArray({ control: form.control, name: `${questionPath}.options` });

    const handleRadioChange = (optionIndex: number) => {
        const currentOptions = form.getValues(`${questionPath}.options`);
        const newOptions = currentOptions.map((opt: any, idx: number) => ({
            ...opt,
            isCorrect: idx === optionIndex
        }));
        form.setValue(`${questionPath}.options`, newOptions, { shouldValidate: true });
    };
    
    return (
        <>
            <FormField
                control={form.control}
                name={`${questionPath}.text.${lang}`}
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Nội dung câu hỏi ({lang.toUpperCase()})</FormLabel>
                        <FormControl><Textarea placeholder="Nhập nội dung câu hỏi..." {...field} value={field.value || ''} onChange={(e) => field.onChange(e.target.value)} /></FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />

            {(questionType === 'single-choice' || questionType === 'multiple-choice') && (
                 <div className="space-y-2 pl-4 border-l-2">
                    <FormLabel>Các lựa chọn ({lang.toUpperCase()})</FormLabel>
                    {fields.map((item, optionIndex) => (
                        <div key={item.id} className="flex items-center gap-2">
                             {lang === 'vi' && (
                                <FormControl>
                                    {questionType === 'single-choice' ? (
                                        <RadioGroup onValueChange={() => handleRadioChange(optionIndex)} >
                                            <RadioGroupItem value={String(optionIndex)} checked={form.watch(`${questionPath}.options.${optionIndex}.isCorrect`)} />
                                        </RadioGroup>
                                    ) : (
                                        <Checkbox 
                                            checked={form.watch(`${questionPath}.options.${optionIndex}.isCorrect`)}
                                            onCheckedChange={(checked) => {
                                                form.setValue(`${questionPath}.options.${optionIndex}.isCorrect`, !!checked, { shouldValidate: true });
                                            }}
                                        />
                                    )}
                                </FormControl>
                            )}
                             {lang === 'en' && <div className="w-4 h-4 mr-2 flex-shrink-0" />}
                            <FormField
                                control={form.control}
                                name={`${questionPath}.options.${optionIndex}.text.${lang}`}
                                render={({ field }) => (
                                   <FormControl><Input {...field} placeholder={`Lựa chọn ${optionIndex + 1}...`} value={field.value || ''} onChange={(e) => field.onChange(e.target.value)} /></FormControl>
                                )}
                            />
                            {lang === 'vi' && fields.length > 1 && <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => remove(optionIndex)}><Trash2 className="h-4 w-4" /></Button>}
                        </div>
                    ))}
                    {lang === 'vi' && (
                        <Button type="button" variant="outline" size="sm" onClick={() => append({ text: {vi: '', en: ''}, isCorrect: false })}>
                            <PlusCircle className="mr-2 h-4 w-4" />Thêm lựa chọn
                        </Button>
                    )}
                </div>
            )}
            
            <FormField
                control={form.control}
                name={`${questionPath}.explanation.${lang}`}
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Lời giải thích ({lang.toUpperCase()})</FormLabel>
                        <FormControl><Textarea placeholder="Giải thích tại sao đáp án này đúng..." {...field} value={field.value || ''} onChange={(e) => field.onChange(e.target.value)} /></FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </>
    )
}
