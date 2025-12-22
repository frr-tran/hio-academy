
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
import { Check, X, ArrowLeft, Loader2, Award, FileQuestion } from 'lucide-react';
import Link from 'next/link';
import { getQuizById, Quiz } from '@/firebase/quizzes';
import { getFirestore, doc, setDoc, serverTimestamp, getDoc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { enrollInCourse } from '@/firebase/courses';

const quizFormSchema = z.object({
  answers: z.record(z.string()),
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
  const [quizResult, setQuizResult] = useState<{ score: number; total: number; passed: boolean } | null>(null);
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
        const fetchedQuiz = await getQuizById(quizId);
        if (!fetchedQuiz) {
          throw new Error('Không tìm thấy bài kiểm tra này.');
        }
        setQuiz(fetchedQuiz);

        const { firestore } = initializeFirebase();
        const submissionRef = doc(firestore, 'quizSubmissions', `${user.uid}_${quizId}`);
        const submissionSnap = await getDoc(submissionRef);

        if (submissionSnap.exists()) {
            const data = submissionSnap.data();
            if (data.status === 'auto-passed' || data.status === 'approved') {
                 setQuizResult({
                    score: data.score,
                    total: fetchedQuiz.questions.length,
                    passed: true,
                });
            }
        }
      } catch (error: any) {
        console.error('Lỗi tải quiz:', error);
        setLoadError(error.message || 'Không thể tải bài kiểm tra.');
        toast({ variant: 'destructive', title: t('error'), description: 'Không thể tải bài kiểm tra.' });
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

    let correctAnswers = 0;
    const totalQuestions = quiz.questions.length;
    const requiresApproval = quiz.requiresApproval || quiz.questions.some(q => !q.hasCorrectAnswer);
    
    quiz.questions.forEach((question, index) => {
        if (!question.hasCorrectAnswer || question.type === 'text' || question.type === 'textarea') return;
        
        const answerIndices: number[] = [];
        if (question.type === 'single-choice') {
            const userAnswerIndex = parseInt(data.answers[String(index)], 10);
            if (!isNaN(userAnswerIndex)) answerIndices.push(userAnswerIndex);
        }
        // TODO: Handle multiple-choice if ever implemented

        const correctOptions = question.options?.map((opt, i) => opt.isCorrect ? i : -1).filter(i => i !== -1) || [];

        if (answerIndices.length === correctOptions.length && answerIndices.every(i => correctOptions.includes(i))) {
            correctAnswers++;
        }
    });

    const score = totalQuestions > 0 ? (correctAnswers / quiz.questions.filter(q=>q.hasCorrectAnswer).length) * 100 : 100;
    const passed = score >= 80;

    const { firestore } = initializeFirebase();
    const submissionRef = doc(firestore, 'quizSubmissions', `${user.uid}_${quizId}`);
    
    await setDoc(submissionRef, {
        quizId: quiz.id,
        quizTitle: quiz.title,
        userId: user.uid,
        userName: user.displayName,
        submittedAt: serverTimestamp(),
        status: requiresApproval ? 'pending-approval' : (passed ? 'auto-passed' : 'rejected'),
        score: requiresApproval ? null : score,
        requiresApproval: requiresApproval,
        answers: Object.entries(data.answers).map(([qIndex, answer]) => ({
            questionText: quiz.questions[parseInt(qIndex)].text,
            answer,
        })),
    });

    if (requiresApproval) {
        toast({ title: "Đã nộp bài!", description: "Bài làm của bạn đã được gửi và đang chờ phê duyệt." });
        router.push('/courses');
    } else {
        setQuizResult({ score, total: totalQuestions, passed });
        if (passed && courseId) {
            try {
                await enrollInCourse(user.uid, courseId);
                toast({ title: "Đã qua & Đã đăng ký!", description: `Bạn đã được đăng ký vào khóa học.` });
            } catch(e) {
                toast({ variant: 'destructive', title: "Lỗi đăng ký", description: "Không thể tự động đăng ký vào khóa học."});
            }
        }
    }
    
    setIsSubmitting(false);
  };
  
  if (loading || authLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (loadError) {
    return (
        <Card>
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

  if (quizResult?.passed) {
     return (
        <Card>
            <CardHeader className="text-center">
                <div className="mx-auto w-fit p-4 rounded-full bg-muted mb-4"><Award className="h-12 w-12 text-green-500"/></div>
                <CardTitle className="text-2xl">Chúc mừng! Bạn đã qua.</CardTitle>
                <CardDescription>
                    Bạn đã đủ điều kiện để đăng ký khóa học này.
                </CardDescription>
            </CardHeader>
            <CardFooter>
                 <Button asChild className="w-full" onClick={() => courseId && router.push(`/courses/${courseId}`)}>
                    <Link href={`/courses/${courseId}`}>Đi tới khóa học</Link>
                </Button>
            </CardFooter>
      </Card>
     )
  }

  return (
    <Card>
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
                      <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex flex-col space-y-2">
                        {q.options?.map((option, oIndex) => (
                          <FormItem key={oIndex} className="flex items-center space-x-3 space-y-0 p-3 rounded-md border border-transparent has-[:checked]:border-primary has-[:checked]:bg-primary/5 transition-all">
                            <FormControl><RadioGroupItem value={String(oIndex)} /></FormControl>
                            <FormLabel className="font-normal cursor-pointer w-full">{option.text}</FormLabel>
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
              Nộp bài
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
