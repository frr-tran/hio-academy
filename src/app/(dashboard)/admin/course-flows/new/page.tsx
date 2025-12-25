
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CourseFlowForm } from '@/components/admin/course-flow-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewCourseFlowPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('cf_form_create_title')}</CardTitle>
        <CardDescription>
          {t('cf_form_create_desc')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <CourseFlowForm />
      </CardContent>
    </Card>
  );
}
