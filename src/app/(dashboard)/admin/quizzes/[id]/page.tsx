// This is a new file to handle editing an existing quiz.
// It will fetch the quiz data based on the ID from the URL
// and populate the QuizForm with it.

'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { QuizForm } from '@/components/admin/quiz-form';
import { useTranslation } from '@/hooks/use-translation';
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { doc, getDoc, Firestore } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { Quiz } from '@/firebase/quizzes';
import { Skeleton } from '@/components/ui/skeleton';


export default function EditQuizPage() {
  const { t } = useTranslation();
  const params = useParams();
  const quizId = params.id as string;
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!quizId) return;

    async function fetchQuiz() {
      const { firestore } = initializeFirebase();
      const quizRef = doc(firestore, 'quizzes', quizId);
      try {
        const docSnap = await getDoc(quizRef);
        if (docSnap.exists()) {
          setQuiz({ id: docSnap.id, ...docSnap.data() } as Quiz);
        } else {
          console.error("No such quiz found!");
        }
      } catch (error) {
        console.error("Error fetching quiz:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchQuiz();
  }, [quizId]);


  return (
    <Card>
      <CardHeader>
        <CardTitle>Chỉnh sửa bài kiểm tra</CardTitle>
        <CardDescription>
            Cập nhật chi tiết cho bài kiểm tra của bạn.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
            <div className="space-y-4">
                <Skeleton className="h-10 w-1/2" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-48 w-full" />
            </div>
        ) : (
          <QuizForm quiz={quiz} />
        )}
      </CardContent>
    </Card>
  );
}
