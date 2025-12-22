'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ActionForm } from '@/components/admin/action-form';
import { getActionById, Action } from '@/firebase/actions';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';

export default function EditActionPage() {
    const params = useParams();
    const id = params.id as string;
    const [action, setAction] = useState<Action | undefined>(undefined);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();

    useEffect(() => {
        if (!id) return;
        async function fetchAction() {
            try {
                const fetchedAction = await getActionById(id);
                if (fetchedAction) {
                    setAction(fetchedAction);
                } else {
                    toast({ variant: 'destructive', title: "Lỗi", description: "Không tìm thấy hành động này." });
                }
            } catch (error) {
                console.error("Không thể tải hành động:", error);
                toast({ variant: 'destructive', title: "Lỗi tải dữ liệu", description: "Không thể lấy thông tin hành động." });
            } finally {
                setLoading(false);
            }
        }
        fetchAction();
    }, [id, toast]);
    
    return (
        <Card>
            <CardHeader>
                <CardTitle>Chỉnh sửa Hành động</CardTitle>
                <CardDescription>
                Cập nhật chi tiết cho hành động của bạn.
                </CardDescription>
            </CardHeader>
            <CardContent>
                {loading ? (
                     <div className="space-y-4">
                        <Skeleton className="h-10 w-1/2" />
                        <Skeleton className="h-24 w-full" />
                        <Skeleton className="h-10 w-1/3" />
                    </div>
                ) : action ? (
                    <ActionForm action={action} />
                ) : (
                    <p>Không tìm thấy thông tin hành động để chỉnh sửa.</p>
                )}
            </CardContent>
        </Card>
    );
}
