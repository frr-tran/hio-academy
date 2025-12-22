'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PlusCircle } from 'lucide-react';
import Link from 'next/link';

export default function CourseFlowsPage() {
  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
            <div>
                <CardTitle>Course Flows</CardTitle>
                <CardDescription>Quản lý và tạo các luồng khóa học tùy chỉnh.</CardDescription>
            </div>
            <Button asChild>
                <Link href="/admin/course-flows/new">
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Thêm mới Course Flow
                </Link>
            </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-center py-10 border-2 border-dashed rounded-lg">
          <p className="text-muted-foreground">Chưa có Course Flow nào.</p>
          <p className="text-muted-foreground">Bắt đầu bằng cách tạo mộtอันใหม่</p>
        </div>
      </CardContent>
    </Card>
  );
}
