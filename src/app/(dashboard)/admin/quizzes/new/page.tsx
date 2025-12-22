'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { QuizForm } from '@/components/admin/quiz-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewQuizPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tạo bài kiểm tra mới</CardTitle>
        <CardDescription>
            Xây dựng một bài kiểm tra độc lập có thể được tái sử dụng trong nhiều khóa học hoặc luồng học tập.
        </CardDescription>
      </CardHeader>
      <CardContent>
          <QuizForm />
      </CardContent>
    </Card>
  );
}
