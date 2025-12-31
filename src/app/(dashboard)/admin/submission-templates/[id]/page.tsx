
'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SubmissionTemplateForm } from '@/components/admin/submission-template-form';
import { useTranslation } from '@/hooks/use-translation';
import { getSubmissionTemplateById, SubmissionTemplate } from '@/firebase/submissions';
import { Skeleton } from '@/components/ui/skeleton';

export default function EditSubmissionTemplatePage() {
  const { t } = useTranslation();
  const params = useParams();
  const templateId = params.id as string;
  const [template, setTemplate] = useState<SubmissionTemplate | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!templateId) return;

    async function fetchTemplate() {
      try {
        const fetchedTemplate = await getSubmissionTemplateById(templateId);
        if (fetchedTemplate) {
          setTemplate(fetchedTemplate);
        } else {
          console.error("Không tìm thấy mẫu bài nộp!");
        }
      } catch (error) {
        console.error("Lỗi tải mẫu bài nộp:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchTemplate();
  }, [templateId]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Chỉnh sửa Mẫu Bài Nộp</CardTitle>
        <CardDescription>
          Cập nhật chi tiết cho mẫu bài nộp này.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : (
          <SubmissionTemplateForm template={template} />
        )}
      </CardContent>
    </Card>
  );
}
