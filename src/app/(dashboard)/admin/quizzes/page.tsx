'use client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { PlusCircle } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function AdminQuizzesPage() {
    const { t } = useTranslation();
    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle>Quản lý Quiz</CardTitle>
                        <CardDescription>Tạo, chỉnh sửa và quản lý các bài kiểm tra có thể tái sử dụng.</CardDescription>
                    </div>
                    <Button asChild>
                        <Link href="/admin/quizzes/new">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Tạo Quiz
                        </Link>
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tiêu đề</TableHead>
                                <TableHead>Số câu hỏi</TableHead>
                                <TableHead>Trạng thái</TableHead>
                                <TableHead>Cập nhật lần cuối</TableHead>
                                <TableHead><span className="sr-only">Hành động</span></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            <TableRow>
                                <TableCell colSpan={5} className="h-24 text-center">
                                    Chưa có bài kiểm tra nào. Bắt đầu tạo một bài mới!
                                </TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    );
}
