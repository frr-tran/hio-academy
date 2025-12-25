
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { QuizForm } from '@/components/admin/quiz-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewQuizPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('quiz_form_create_title')}</CardTitle>
        <CardDescription>
            {t('quiz_form_create_desc')}
        </CardDescription>
      </CardHeader>
      <CardContent>
          <QuizForm />
      </CardContent>
    </Card>
  );
}
