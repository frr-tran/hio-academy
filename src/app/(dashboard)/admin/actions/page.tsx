'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';
import Link from 'next/link';

export default function ActionsListPage() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Danh sách Hành động</CardTitle>
            <CardDescription>Quản lý các hành động có thể tái sử dụng cho luồng học tập.</CardDescription>
          </div>
          <Button asChild>
            <Link href="/admin/actions/new">
              <PlusCircle className="mr-2 h-4 w-4" />
              Tạo hành động mới
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          {/* Table for actions will go here */}
          <div className="p-4 text-center text-muted-foreground">
            <p>Chưa có hành động nào được tạo.</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
