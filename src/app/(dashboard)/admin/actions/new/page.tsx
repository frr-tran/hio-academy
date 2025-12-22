'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ActionForm } from '@/components/admin/action-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewActionPage() {
    const { t } = useTranslation();
    return (
        <Card>
            <CardHeader>
                <CardTitle>Tạo hành động mới</CardTitle>
                <CardDescription>
                Định nghĩa một hành động có thể tái sử dụng để xây dựng các luồng học tập phức tạp.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ActionForm />
            </CardContent>
        </Card>
    );
}
