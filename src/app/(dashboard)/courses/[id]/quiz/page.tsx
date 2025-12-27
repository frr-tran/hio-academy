
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { getCourseById, Course, QuizQuestion, markLessonProgress, getLessonProgressForCourse } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/hooks/use-translation';
import { useToast } from '@/hooks/use-toast';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { Check, X, ArrowLeft, Loader2, Award, FileQuestion } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const quizFormSchema = z.object({
  answers: z.record(z.string()),
});

type QuizFormValues = z.infer<typeof quizFormSchema>;

export default function CourseQuizPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t, language } = useTranslation();
  const { toast } = useToast();
  const courseId = params.id as string;

  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [quizResult, setQuizResult] = useState<{ score: number; total: number; passed: boolean; answers: Record<string, string>; correctCount: number } | null>(null);

  const form = useForm<QuizFormValues>({
    resolver: zodResolver(quizFormSchema),
    defaultValues: {
      answers: {},
    },
  });

  const getBilingualValue = (field: any) => {
    if (typeof field === 'string') return field;
    if (typeof field === 'object' && field !== null) {
      return field[language] || field.vi;
    }
    return '';
  };

  useEffect(() => {
    async function fetchCourseAndProgress() {
      if (!courseId || !user) return;
      setLoading(true);
      try {
        const courseData = await getCourseById(courseId);
        if (!courseData || !courseData.quiz || courseData.quiz.length === 0) {
          toast({ variant: 'destructive', title: t('error'), description: t('quiz_not_found') });
          router.replace(`/courses/${courseId}`);
          return;
        }
        setCourse(courseData);

        const progressMap = await getLessonProgressForCourse(user.uid, courseId);
        const quizProgress = progressMap.get(`${courseId}_final_quiz`);

        if (quizProgress && quizProgress.quizScore && quizProgress.quizScore >= 80) {
            const totalQuestions = courseData.quiz.length;
            let correctCount = 0;
            if (quizProgress.answers) {
              courseData.quiz.forEach((question, index) => {
                const userAnswerIndex = parseInt(quizProgress.answers![String(index)], 10);
                if (userAnswerIndex === question.correctAnswer) {
                  correctCount++;
                }
              });
            } else {
              // Estimate if answers are not stored
              correctCount = Math.round((quizProgress.quizScore / 100) * totalQuestions);
            }

            setQuizResult({
                score: quizProgress.quizScore,
                total: totalQuestions,
                passed: true,
                answers: quizProgress.answers || {}, // Load answers if available
                correctCount: correctCount,
            });
        }

      } catch (error) {
        console.error('Failed to fetch course quiz:', error);
        toast({ variant: 'destructive', title: t('error'), description: t('quiz_load_error') });
      } finally {
        setLoading(false);
      }
    }
    if(!authLoading){
        fetchCourseAndProgress();
    }
  }, [courseId, user, authLoading, router, t, toast]);

  const onSubmit = async (data: QuizFormValues) => {
    if (!course?.quiz || !user) return;
    setIsSubmitting(true);

    let correctAnswers = 0;
    const totalQuestions = course.quiz.length;

    course.quiz.forEach((question, index) => {
      const userAnswerIndex = parseInt(data.answers[String(index)], 10);
      if (userAnswerIndex === question.correctAnswer) {
        correctAnswers++;
      }
    });

    const score = totalQuestions > 0 ? (correctAnswers / totalQuestions) * 100 : 0;
    const passed = score >= 80;

    setQuizResult({ score, total: totalQuestions, passed, answers: data.answers, correctCount: correctAnswers });

    try {
        await markLessonProgress(user.uid, courseId, 'final_quiz', 'complete', { quizScore: score, answers: data.answers });
    } catch(error) {
        console.error("Failed to save quiz score:", error);
    }
    
    setIsSubmitting(false);
  };

  if (loading || authLoading) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-8 w-2/3" />
        <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (!course) {
    return null;
  }

  if (quizResult) {
    const questionsWithAnswers = course.quiz?.filter(q => q.correctAnswer != null) ?? [];
    const totalGradable = questionsWithAnswers.length;
    const correctCount = Object.entries(quizResult.answers).reduce((acc, [qIndex, answer]) => {
      const question = course.quiz![parseInt(qIndex)];
      if (question && parseInt(answer) === question.correctAnswer) {
        return acc + 1;
      }
      return acc;
    }, 0);
    const score = totalGradable > 0 ? (correctCount / totalGradable) * 100 : 0;
    
    return (
      <Card className="max-w-2xl mx-auto">
        <CardHeader className="text-center">
            <div className="mx-auto w-fit p-4 rounded-full bg-muted mb-4">
                {quizResult.passed ? <Award className="h-12 w-12 text-green-500"/> : <FileQuestion className="h-12 w-12 text-destructive"/>}
            </div>
          <CardTitle className="text-2xl">{quizResult.passed ? t('quiz_passed_title') : t('quiz_failed_title')}</CardTitle>
          <CardDescription>
            {t('you_scored_count', { correct: correctCount, total: totalGradable })} ({score.toFixed(0)}%)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
            {course.quiz?.map((q, qIndex) => {
                const userAnswerIndex = parseInt(quizResult.answers[qIndex], 10);
                const isCorrect = userAnswerIndex === q.correctAnswer;
                return (
                    <div key={qIndex} className="p-4 border rounded-lg">
                        <p className="font-semibold">{qIndex + 1}. {getBilingualValue(q.question)}</p>
                        <div className="mt-2 space-y-2">
                            {q.options.map((option, oIndex) => {
                                const isUserAnswer = oIndex === userAnswerIndex;
                                const isCorrectAnswer = oIndex === q.correctAnswer;
                                
                                return (
                                    <div key={oIndex} className={cn(
                                        "flex items-center gap-3 p-2 rounded-md border",
                                        isUserAnswer && !isCorrect && "bg-red-100 border-red-300 dark:bg-red-900/30 dark:border-red-700",
                                        isCorrectAnswer && "bg-green-100 border-green-300 dark:bg-green-900/30 dark:border-green-700"
                                    )}>
                                        {isUserAnswer && !isCorrect && <X className="h-5 w-5 text-red-600 flex-shrink-0" />}
                                        {isCorrectAnswer && <Check className="h-5 w-5 text-green-600 flex-shrink-0" />}
                                        {!isUserAnswer && !isCorrectAnswer && <div className="h-5 w-5 flex-shrink-0" />}
                                        <span className="text-sm">{getBilingualValue(option)}</span>
                                    </div>
                                )
                            })}
                        </div>
                        {!isCorrect && q.explanation && (
                            <div className="mt-3 text-xs p-2 bg-muted rounded-md">
                                <strong>{t('quiz_explanation_label')}:</strong> {getBilingualValue(q.explanation)}
                            </div>
                        )}
                    </div>
                )
            })}
        </CardContent>
        <CardFooter className="flex-col gap-4">
          {quizResult.passed ? (
            <Button asChild className="w-full">
              <Link href={`/courses/${courseId}/certificate`}>{t('get_your_certificate')}</Link>
            </Button>
          ) : (
            <Button onClick={() => {
                setQuizResult(null);
                form.reset({ answers: {} });
            }} className="w-full">
                {t('quiz_retry')}
            </Button>
          )}
           <Button asChild variant="outline" className="w-full">
              <Link href={`/courses/${courseId}`}>{t('back_to_course')}</Link>
            </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
        <Button variant="ghost" onClick={() => router.push(`/courses/${courseId}`)} className="mb-2">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t('back_to_course')}
        </Button>
      <Card>
        <CardHeader>
          <CardTitle>{t('final_quiz_title')}: {getBilingualValue(course.title)}</CardTitle>
          <CardDescription>{t('final_quiz_page_desc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
              {course.quiz?.map((q, qIndex) => (
                <FormField
                  key={qIndex}
                  control={form.control}
                  name={`answers.${qIndex}`}
                  render={({ field }) => (
                    <FormItem className="space-y-3 border p-4 rounded-lg">
                      <FormLabel className="font-semibold text-base">{qIndex + 1}. {getBilingualValue(q.question)}</FormLabel>
                      <FormControl>
                        <RadioGroup
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                          className="flex flex-col space-y-2"
                        >
                          {q.options.map((option, oIndex) => (
                            <FormItem key={oIndex} className="flex items-center space-x-3 space-y-0 p-3 rounded-md border border-transparent has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-all">
                              <FormControl>
                                <RadioGroupItem value={String(oIndex)} />
                              </FormControl>
                              <FormLabel className="font-normal cursor-pointer w-full">
                                {getBilingualValue(option)}
                              </FormLabel>
                            </FormItem>
                          ))}
                        </RadioGroup>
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
