'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function NewActionPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tạo hành động mới</CardTitle>
        <CardDescription>
          Định nghĩa một hành động mới để sử dụng trong các luồng học tập.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* The form to create a new action will go here */}
        <p className="text-muted-foreground">Form tạo hành động sẽ được triển khai ở đây.</p>
      </CardContent>
    </Card>
  );
}
