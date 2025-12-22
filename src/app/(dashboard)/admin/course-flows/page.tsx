'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PlusCircle, MoreHorizontal, Edit, Trash2, Workflow } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { CourseFlow, getAllCourseFlows, deleteCourseFlow } from '@/firebase/course-flows';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useTranslation } from '@/hooks/use-translation';

export default function CourseFlowsPage() {
  const { user, role } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;
  
  const [flows, setFlows] = useState<CourseFlow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!user || (role !== 'admin' && role !== 'teacher')) return;
    setLoading(true);
    try {
      const fetchedFlows = await getAllCourseFlows();
      setFlows(fetchedFlows);
    } catch(error) {
      console.error("Failed to fetch course flows:", error);
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể tải danh sách course flow.'});
    } finally {
      setLoading(false);
    }
  }, [user, role, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async (flowId: string) => {
    try {
      await deleteCourseFlow(flowId);
      toast({ title: 'Đã xóa', description: 'Course flow đã được xóa thành công.' });
      fetchData();
    } catch(error) {
      console.error("Failed to delete course flow:", error);
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể xóa course flow.' });
    }
  };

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
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tên Flow</TableHead>
                <TableHead>Số Trigger</TableHead>
                <TableHead>Tạo bởi</TableHead>
                <TableHead>Cập nhật lần cuối</TableHead>
                <TableHead className="text-right">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-10" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : flows.length > 0 ? (
                flows.map(flow => (
                  <TableRow key={flow.id}>
                    <TableCell className="font-medium">{flow.name}</TableCell>
                    <TableCell>{flow.triggerGroups.length}</TableCell>
                    <TableCell>{flow.createdBy.slice(0,10)}...</TableCell>
                    <TableCell>{flow.updatedAt ? formatDistanceToNow(flow.updatedAt.toDate(), { addSuffix: true, locale }) : 'N/A'}</TableCell>
                    <TableCell className="text-right">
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
                              <Link href={`/admin/course-flows/${flow.id}`}>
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
                            <AlertDialogTitle>{t('are_you_sure')}</AlertDialogTitle>
                            <AlertDialogDescription>
                              Hành động này không thể hoàn tác. Flow sẽ bị xóa vĩnh viễn.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDelete(flow.id)}
                              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                            >
                              {t('delete')}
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
                    <p className="text-muted-foreground">Chưa có Course Flow nào.</p>
                    <p className="text-muted-foreground">Bắt đầu bằng cách tạo mộtอันใหม่</p>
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
