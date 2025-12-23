
'use client';

import { useState, useEffect } from 'react';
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
import { ArrowLeft, Loader2, Award, FileQuestion } from 'lucide-react';
import Link from 'next/link';
import { Quiz, getQuizByIdViaFunction, submitQuizViaFunction } from '@/firebase/quizzes';
import { enrollInCourse } from '@/firebase/courses';
import { Timestamp } from 'firebase/firestore';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';

const quizFormSchema = z.object({
  answers: z.record(z.any()),
});

type QuizFormValues = z.infer<typeof quizFormSchema>;

export default function StandaloneQuizPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const { user, loading: authLoading } = useAuth();
  const { t, language } = useTranslation();
  const { toast } = useToast();
  
  const quizId = params.quizId as string;
  const courseId = searchParams.get('courseId');

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [quizResult, setQuizResult] = useState<{ score: number; passed: boolean } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  
  const form = useForm<QuizFormValues>({
    resolver: zodResolver(quizFormSchema),
    defaultValues: { answers: {} },
  });

  useEffect(() => {
    async function fetchQuizAndCheckStatus() {
      if (!quizId || !user) return;
      setLoading(true);
      setLoadError(null);
      try {
        const result = await getQuizByIdViaFunction(quizId);
        
        if (!result || !result.quiz) {
          throw new Error('Không tìm thấy bài kiểm tra này hoặc bạn không có quyền truy cập.');
        }
        setQuiz(result.quiz);

        if (result.submission) {
            const { submission } = result;
            if (submission.status === 'auto-passed' || submission.status === 'approved') {
                 setQuizResult({
                    score: submission.score || 0,
                    passed: true,
                });
            }
        }
      } catch (error: any) {
        console.error('Lỗi tải quiz:', error);
        const errorMessage = error.message || 'Không thể tải bài kiểm tra.';
        setLoadError(errorMessage);
        toast({ variant: 'destructive', title: t('error'), description: errorMessage });
      } finally {
        setLoading(false);
      }
    }
    if (!authLoading && user) {
      fetchQuizAndCheckStatus();
    } else if (!authLoading) {
      router.push('/login');
    }
  }, [quizId, user, authLoading, router, t, toast]);

  const onSubmit = async (data: QuizFormValues) => {
    if (!quiz || !user) return;
    setIsSubmitting(true);

    try {
        const result = await submitQuizViaFunction(quiz.id, data.answers);

        if(result.status === 'pending-approval') {
            toast({ title: "Đã nộp bài!", description: "Bài làm của bạn đã được gửi và đang chờ phê duyệt." });
            router.push('/courses');
            return;
        }

        setQuizResult({ score: result.score, passed: result.passed });

        if (result.passed && courseId) {
            try {
                await enrollInCourse(user.uid, courseId);
                toast({ title: "Đã qua & Đã đăng ký!", description: `Bạn đã được đăng ký vào khóa học.` });
            } catch(e) {
                toast({ variant: 'destructive', title: "Lỗi đăng ký", description: "Không thể tự động đăng ký vào khóa học."});
            }
        }
    } catch(error: any) {
        console.error("Lỗi nộp bài:", error);
        toast({ variant: 'destructive', title: 'Nộp bài thất bại', description: error.message || 'Đã có lỗi xảy ra.' });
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
                    <Link href="/courses">Trở lại trang khóa học</Link>
                </Button>
            </CardFooter>
        </Card>
    )
  }

  if (!quiz) return null;

  if (quizResult) {
     return (
        <Card className="max-w-2xl mx-auto">
            <CardHeader className="text-center">
                <div className="mx-auto w-fit p-4 rounded-full bg-muted mb-4">
                    {quizResult.passed ? <Award className="h-12 w-12 text-green-500"/> : <FileQuestion className="h-12 w-12 text-destructive"/>}
                </div>
                <CardTitle className="text-2xl">{quizResult.passed ? t('quiz_passed_title') : t('quiz_failed_title')}</CardTitle>
                <CardDescription>
                    {t('you_scored', { score: quizResult.score.toFixed(0), total: quiz.questions.filter(q => q.hasCorrectAnswer).length })}
                </CardDescription>
            </CardHeader>
            <CardContent>
                {quizResult.passed ? (
                    <p className="text-center text-green-600">{t('quiz_passed_desc')}</p>
                ) : (
                    <p className="text-center text-destructive">{t('quiz_failed_desc')}</p>
                )}
            </CardContent>
            <CardFooter className="flex-col gap-4">
                {quizResult.passed && courseId ? (
                    <Button asChild className="w-full">
                        <Link href={`/courses/${courseId}`}>Đi tới khóa học</Link>
                    </Button>
                ) : !quizResult.passed ? (
                     <Button onClick={() => {
                        setQuizResult(null);
                        form.reset({ answers: {} });
                    }} className="w-full">
                        {t('quiz_retry')}
                    </Button>
                ) : null}
                 <Button asChild variant="outline" className="w-full">
                    <Link href="/courses">Trở lại trang khóa học</Link>
                </Button>
            </CardFooter>
      </Card>
     )
  }

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>{quiz.title}</CardTitle>
        <CardDescription>{quiz.description || "Hoàn thành bài kiểm tra này để tiếp tục."}</CardDescription>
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
                    <FormLabel className="font-semibold text-base">{qIndex + 1}. {q.text}</FormLabel>
                    <FormControl>
                        {q.type === 'single-choice' && q.options ? (
                            <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex flex-col space-y-2">
                                {q.options.map((option, oIndex) => (
                                <FormItem key={oIndex} className="flex items-center space-x-3 space-y-0 p-3 rounded-md border border-transparent has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-all">
                                    <FormControl><RadioGroupItem value={String(oIndex)} /></FormControl>
                                    <FormLabel className="font-normal cursor-pointer w-full">{option.text}</FormLabel>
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
                                                <FormLabel className="font-normal cursor-pointer w-full">{option.text}</FormLabel>
                                            </FormItem>
                                        )}
                                    />
                                ))}
                            </div>
                        ) : q.type === 'text' ? (
                            <Input {...field} />
                        ) : q.type === 'textarea' ? (
                            <Textarea {...field} />
                        ) : null}
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
             <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Nộp bài
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
