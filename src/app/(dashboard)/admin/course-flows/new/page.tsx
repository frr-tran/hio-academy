'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
        <div className="text-center py-10 border-2 border-dashed rounded-lg">
            <p className="text-muted-foreground">Form tạo Course Flow sẽ được xây dựng ở đây.</p>
        </div>
      </CardContent>
    </Card>
  );
}
