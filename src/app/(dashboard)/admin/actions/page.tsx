'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusCircle, MoreHorizontal, Edit, Trash2, Workflow, TestTube2, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { getAllActions, deleteAction, Action } from '@/firebase/actions';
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
import { Badge } from '@/components/ui/badge';

export default function ActionsListPage() {
  const [actions, setActions] = useState<Action[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const fetchedActions = await getAllActions();
      setActions(fetchedActions);
    } catch (error) {
      console.error('Failed to fetch actions:', error);
      toast({
        variant: 'destructive',
        title: "Lỗi tải dữ liệu",
        description: "Không thể lấy danh sách các hành động.",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async (actionId: string) => {
    try {
      await deleteAction(actionId);
      toast({ title: 'Đã xóa!', description: 'Hành động đã được xóa thành công.' });
      fetchData(); // Refresh the list
    } catch (error) {
      console.error('Failed to delete action:', error);
      toast({
        variant: 'destructive',
        title: 'Xóa thất bại',
        description: 'Không thể xóa hành động này. Vui lòng thử lại.',
      });
    }
  };

  const ActionIcon = ({ type }: { type: Action['type'] }) => {
    switch (type) {
      case 'quiz':
        return <TestTube2 className="h-4 w-4 mr-2" />;
      case 'approval':
        return <UserCheck className="h-4 w-4 mr-2" />;
      case 'videoSubmission':
        return <Workflow className="h-4 w-4 mr-2" />;
      case 'interview':
        return <Workflow className="h-4 w-4 mr-2" />;
      default:
        return null;
    }
  };
  
  const getActionTypeName = (type: Action['type']) => {
    switch (type) {
        case 'quiz': return 'Làm bài kiểm tra';
        case 'approval': return 'Chờ duyệt';
        case 'videoSubmission': return 'Nộp Video';
        case 'interview': return 'Phỏng vấn';
        default: return type;
    }
  }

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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tên hành động</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead>Mô tả</TableHead>
                <TableHead><span className="sr-only">Hành động</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-48" /></TableCell>
                    <TableCell><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : actions.length > 0 ? (
                actions.map((action) => (
                  <TableRow key={action.id}>
                    <TableCell className="font-medium">{action.name}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="flex items-center w-fit">
                        <ActionIcon type={action.type} />
                        {getActionTypeName(action.type)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{action.description}</TableCell>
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
                              <Link href={`/admin/actions/${action.id}`}>
                                <Edit className="mr-2 h-4 w-4" /> Chỉnh sửa
                              </Link>
                            </DropdownMenuItem>
                            <AlertDialogTrigger asChild>
                              <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive">
                                <Trash2 className="mr-2 h-4 w-4" /> Xóa
                              </DropdownMenuItem>
                            </AlertDialogTrigger>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Bạn có chắc chắn không?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Hành động này không thể hoàn tác. Hành động sẽ bị xóa vĩnh viễn.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Hủy</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDelete(action.id)}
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
                  <TableCell colSpan={4} className="h-24 text-center">
                    Chưa có hành động nào được tạo.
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