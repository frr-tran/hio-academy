'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';

export default function SubmissionsPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tính năng đã bị xóa</CardTitle>
        <CardDescription>
          Tính năng quản lý bài nộp quiz đã được xóa khỏi hệ thống.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p>Vui lòng điều hướng đến các phần khác của trang quản trị.</p>
      </CardContent>
    </Card>
  );
}
