
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmissionTemplateForm } from '@/components/admin/submission-template-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewSubmissionTemplatePage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tạo Mẫu Bài Nộp Mới</CardTitle>
        <CardDescription>
          Thiết kế một form cho học viên nộp bài tập, dự án hoặc các tệp tin khác.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SubmissionTemplateForm />
      </CardContent>
    </Card>
  );
}
