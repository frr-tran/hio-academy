
'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { PlusCircle, MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useTranslation } from '@/hooks/use-translation';
import { getAllSubmissionTemplates, deleteSubmissionTemplate, SubmissionTemplate } from '@/firebase/submissions';

export default function SubmissionTemplatesPage() {
  const { t, language } = useTranslation();
  const { toast } = useToast();
  const locale = language === 'vi' ? vi : enUS;
  
  const [templates, setTemplates] = useState<SubmissionTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const fetchedTemplates = await getAllSubmissionTemplates();
      setTemplates(fetchedTemplates);
    } catch(error) {
      console.error("Failed to fetch submission templates:", error);
      toast({ variant: 'destructive', title: t('error'), description: "Không thể tải danh sách mẫu bài nộp."});
    } finally {
      setLoading(false);
    }
  }, [toast, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async (templateId: string) => {
    try {
      await deleteSubmissionTemplate(templateId);
      toast({ title: "Đã xóa!", description: "Mẫu bài nộp đã được xóa thành công." });
      fetchData();
    } catch(error) {
      console.error("Failed to delete template:", error);
      toast({ variant: 'destructive', title: t('error'), description: "Không thể xóa mẫu bài nộp." });
    }
  };

  const getDisplayTitle = (title: any) => {
    if (typeof title === 'object' && title !== null) {
      return title[language] || title.vi || title.en || '';
    }
    return title || '';
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
            <div>
                <CardTitle>Quản lý Mẫu Bài Nộp</CardTitle>
                <CardDescription>Tạo và quản lý các mẫu bài nộp cho khóa học của bạn.</CardDescription>
            </div>
            <Button asChild>
                <Link href="/admin/submission-templates/new">
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Tạo mẫu mới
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
                <TableHead>Số trường</TableHead>
                <TableHead>Cập nhật lần cuối</TableHead>
                <TableHead className="text-right">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : templates.length > 0 ? (
                templates.map(template => (
                  <TableRow key={template.id}>
                    <TableCell className="font-medium">{getDisplayTitle(template.title)}</TableCell>
                    <TableCell>{template.fields.length}</TableCell>
                    <TableCell>{template.updatedAt ? formatDistanceToNow(template.updatedAt.toDate(), { addSuffix: true, locale }) : 'N/A'}</TableCell>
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
                              <Link href={`/admin/submission-templates/${template.id}`}>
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
                              Hành động này không thể hoàn tác. Mẫu bài nộp sẽ bị xóa vĩnh viễn.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDelete(template.id)}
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
                  <TableCell colSpan={4} className="h-24 text-center">
                    <p className="text-muted-foreground">Chưa có mẫu bài nộp nào.</p>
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
