'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CourseFlowForm } from '@/components/admin/course-flow-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewCourseFlowPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tạo Course Flow mới</CardTitle>
        <CardDescription>
          Thiết kế một quy trình học tập và đánh giá tùy chỉnh cho các khóa học của bạn.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <CourseFlowForm />
      </CardContent>
    </Card>
  );
}
