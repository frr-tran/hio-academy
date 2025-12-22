'use client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';

export default function AdminQuizzesPage() {
    const { t } = useTranslation();
    return (
        <Card>
            <CardHeader>
                <CardTitle>Quản lý Quiz</CardTitle>
                <CardDescription>Tạo, chỉnh sửa và quản lý các bài kiểm tra có thể tái sử dụng.</CardDescription>
            </CardHeader>
            <CardContent>
                <p>Tính năng đang được xây dựng.</p>
            </CardContent>
        </Card>
    );
}
