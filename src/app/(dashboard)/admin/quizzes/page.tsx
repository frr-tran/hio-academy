'use client';
import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { PlusCircle, MoreHorizontal, Edit, Trash2, Eye, EyeOff } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { getAllQuizzesForStaff, Quiz, deleteQuiz } from '@/firebase/quizzes';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function AdminQuizzesPage() {
    const { t, language } = useTranslation();
    const { user, role } = useAuth();
    const { toast } = useToast();
    const locale = language === 'vi' ? vi : enUS;

    const [quizzes, setQuizzes] = useState<Quiz[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchData = useCallback(async () => {
        if (!user || (role !== 'admin' && role !== 'teacher')) return;
        setLoading(true);
        try {
            const fetchedQuizzes = await getAllQuizzesForStaff();
            setQuizzes(fetchedQuizzes);
        } catch (error) {
            console.error("Failed to fetch quizzes:", error);
            toast({
                variant: 'destructive',
                title: t('error'),
                description: "Không thể tải danh sách bài kiểm tra."
            });
        } finally {
            setLoading(false);
        }
    }, [user, role, toast, t]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleDelete = async (quizId: string) => {
        try {
            await deleteQuiz(quizId);
            toast({
                title: 'Đã xóa!',
                description: 'Bài kiểm tra đã được xóa thành công.',
            });
            fetchData(); // Refresh the list
        } catch(error) {
            console.error('Failed to delete quiz:', error);
            toast({
                variant: 'destructive',
                title: 'Xóa thất bại',
                description: 'Không thể xóa bài kiểm tra. Vui lòng thử lại.'
            });
        }
    };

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
                            {loading ? (
                                Array.from({ length: 3 }).map((_, i) => (
                                    <TableRow key={i}>
                                        <TableCell><Skeleton className="h-4 w-48" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
                                    </TableRow>
                                ))
                            ) : quizzes.length > 0 ? (
                                quizzes.map(quiz => (
                                    <TableRow key={quiz.id}>
                                        <TableCell className="font-medium">{quiz.title}</TableCell>
                                        <TableCell>{quiz.questions.length}</TableCell>
                                        <TableCell>
                                            <Badge variant={quiz.isPublic ? 'default' : 'secondary'} className="capitalize flex items-center gap-1">
                                                {quiz.isPublic ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                                                {quiz.isPublic ? "Công khai" : "Riêng tư"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            {quiz.updatedAt ? formatDistanceToNow(quiz.updatedAt.toDate(), { addSuffix: true, locale }) : 'N/A'}
                                        </TableCell>
                                        <TableCell>
                                            <AlertDialog>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button aria-haspopup="true" size="icon" variant="ghost">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                            <span className="sr-only">Mở menu</span>
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem asChild>
                                                            <Link href={`/admin/quizzes/${quiz.id}`}>
                                                                <Edit className="mr-2 h-4 w-4" /> {t('edit')}
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive">
                                                                <Trash2 className="mr-2 h-4 w-4" /> {t('delete')}
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Bạn có chắc chắn không?</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            Hành động này không thể hoàn tác. Bài quiz sẽ bị xóa vĩnh viễn.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Hủy</AlertDialogCancel>
                                                        <AlertDialogAction
                                                            onClick={() => handleDelete(quiz.id)}
                                                            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                                                        >
                                                            Xóa
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">
                                        Chưa có bài kiểm tra nào. Bắt đầu tạo một bài mới!
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    );
}
