
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmissionTemplateForm } from '@/components/admin/submission-template-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewSubmissionTemplatePage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('template_form_create_title')}</CardTitle>
        <CardDescription>
          {t('template_form_create_desc')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SubmissionTemplateForm />
      </CardContent>
    </Card>
  );
}

    