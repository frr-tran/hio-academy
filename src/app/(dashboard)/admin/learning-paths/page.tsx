'use client';

import { useState, useEffect, useCallback } from 'react';
import { getAllLearningPathsForStaff, LearningPath, deleteLearningPath } from '@/firebase/learning-paths';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { PlusCircle, MoreHorizontal, Edit, Trash2, Route, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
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
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/hooks/use-translation';
import { Badge } from '@/components/ui/badge';

export default function LearningPathsPage() {
  const [learningPaths, setLearningPaths] = useState<LearningPath[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      // Use the new staff-specific function
      const paths = await getAllLearningPathsForStaff();
      setLearningPaths(paths);
    } catch (error) {
      console.error('Không thể tìm nạp lộ trình học tập:', error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: t('lp_load_error_desc'),
      });
    } finally {
      setLoading(false);
    }
  }, [toast, user, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async (id: string) => {
    try {
      await deleteLearningPath(id);
      toast({
        title: t('lp_deleted_title'),
        description: t('lp_deleted_desc'),
      });
      fetchData();
    } catch (error) {
      console.error("Không thể xóa lộ trình học tập:", error);
      toast({
        variant: "destructive",
        title: t('error'),
        description: t('lp_delete_error_desc'),
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>{t('lp_manage_title')}</CardTitle>
            <CardDescription>{t('lp_manage_desc')}</CardDescription>
          </div>
          <Button asChild>
            <Link href="/admin/learning-paths/new">
              <PlusCircle className="mr-2 h-4 w-4" />
              {t('lp_create_new')}
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('title_header')}</TableHead>
                <TableHead>{t('lp_courses_count_header')}</TableHead>
                <TableHead>{t('status_header')}</TableHead>
                <TableHead>{t('last_updated_header')}</TableHead>
                <TableHead><span className="sr-only">{t('actions_header')}</span></TableHead>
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
                    <TableCell><Skeleton className="h-6 w-6 rounded-full" /></TableCell>
                  </TableRow>
                ))
              ) : learningPaths.length > 0 ? (
                learningPaths.map((path) => (
                  <TableRow key={path.id}>
                    <TableCell className="font-medium">{path.title}</TableCell>
                    <TableCell>{path.courseIds.length}</TableCell>
                    <TableCell>
                        <Badge variant={path.isPublic ? 'default' : 'secondary'} className="capitalize flex items-center gap-1">
                            {path.isPublic ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                            {path.isPublic ? t('public_toggle') : t('draft_status')}
                        </Badge>
                    </TableCell>
                    <TableCell>
                      {formatDistanceToNow(path.updatedAt.toDate(), { addSuffix: true, locale })}
                    </TableCell>
                    <TableCell>
                      <AlertDialog>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button aria-haspopup="true" size="icon" variant="ghost">
                              <MoreHorizontal className="h-4 w-4" />
                              <span className="sr-only">{t('open_menu')}</span>
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={`/admin/learning-paths/${path.id}`}>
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
                              {t('lp_delete_confirm_desc')}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDelete(path.id)}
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
                    {t('lp_not_found')}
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
