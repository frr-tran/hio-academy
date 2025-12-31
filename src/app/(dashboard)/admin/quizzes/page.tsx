'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminQuizzesPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tính năng đã bị xóa</CardTitle>
        <CardDescription>
          Tính năng quản lý quiz đã được xóa khỏi hệ thống.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p>Vui lòng điều hướng đến các phần khác của trang quản trị.</p>
      </CardContent>
    </Card>
  );
}
