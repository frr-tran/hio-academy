
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { PlusCircle, MoreHorizontal, Edit, Trash2, Workflow } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { CourseFlow, getAllCourseFlows, deleteCourseFlow } from '@/firebase/course-flows';
import { getAllCourses, Course } from '@/firebase/courses';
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
import { Badge } from '@/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export default function CourseFlowsPage() {
  const { user, role } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;
  
  const [flows, setFlows] = useState<CourseFlow[]>([]);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const fetchData = useCallback(async () => {
    if (!user || (role !== 'admin' && role !== 'teacher')) return;
    setLoading(true);
    try {
      const [fetchedFlows, fetchedCourses] = await Promise.all([
        getAllCourseFlows(),
        getAllCourses(user.uid, role),
      ]);
      setFlows(fetchedFlows);
      setAllCourses(fetchedCourses);
    } catch(error) {
      console.error("Failed to fetch data:", error);
      toast({ variant: 'destructive', title: t('error'), description: 'Could not load page data.'});
    } finally {
      setLoading(false);
    }
  }, [user, role, toast, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const coursesByFlowId = useMemo(() => {
    const map = new Map<string, string[]>();
    allCourses.forEach(course => {
        if (course.courseFlowId) {
            if (!map.has(course.courseFlowId)) {
                map.set(course.courseFlowId, []);
            }
            const courseTitle = typeof course.title === 'object' ? (course.title.vi || course.title.en) : course.title;
            if (courseTitle) {
                map.get(course.courseFlowId)!.push(courseTitle);
            }
        }
    });
    return map;
  }, [allCourses]);

  const handleDelete = async (flowId: string) => {
    try {
      await deleteCourseFlow(flowId);
      toast({ title: t('cf_delete_success_title'), description: t('cf_delete_success_desc') });
      fetchData();
    } catch(error) {
      console.error("Failed to delete course flow:", error);
      toast({ variant: 'destructive', title: t('error'), description: t('cf_delete_error_desc') });
    }
  };
  
  const paginatedFlows = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = startIndex + rowsPerPage;
    return flows.slice(startIndex, endIndex);
  }, [flows, currentPage, rowsPerPage]);

  const totalPages = Math.ceil(flows.length / rowsPerPage);

  const getTriggerTypeName = (triggerType: string) => {
    switch (triggerType) {
        case 'before-enroll': return t('cf_form_trigger_before_enroll');
        case 'after-learning': return t('cf_form_trigger_after_learning');
        case 'after-certification': return t('cf_form_trigger_after_certification');
        default: return triggerType;
    }
  }


  return (
    <TooltipProvider>
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
            <div>
                <CardTitle>{t('cf_manage_title')}</CardTitle>
                <CardDescription>{t('cf_manage_desc')}</CardDescription>
            </div>
            <Button asChild>
                <Link href="/admin/course-flows/new">
                    <PlusCircle className="mr-2 h-4 w-4" />
                    {t('cf_create_new')}
                </Link>
            </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('cf_table_header_name')}</TableHead>
                <TableHead>Khóa học áp dụng</TableHead>
                <TableHead>{t('cf_table_header_triggers')}</TableHead>
                <TableHead className="hidden sm:table-cell">{t('last_updated_header')}</TableHead>
                <TableHead className="text-right">{t('actions_header')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                    <TableCell className="hidden sm:table-cell"><Skeleton className="h-5 w-32" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : paginatedFlows.length > 0 ? (
                paginatedFlows.map(flow => {
                  const appliedCourses = coursesByFlowId.get(flow.id) || [];
                  return (
                  <TableRow key={flow.id}>
                    <TableCell className="font-medium">{flow.name}</TableCell>
                    <TableCell>
                        {appliedCourses.length > 0 ? (
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Badge variant="outline" className="cursor-pointer">{appliedCourses.length} khóa học</Badge>
                                </TooltipTrigger>
                                <TooltipContent>
                                    <ul className="list-disc pl-4">
                                        {appliedCourses.map((title, i) => <li key={i}>{title}</li>)}
                                    </ul>
                                </TooltipContent>
                            </Tooltip>
                        ) : (
                            <span className="text-xs text-muted-foreground">Chưa có</span>
                        )}
                    </TableCell>
                    <TableCell>
                        <div className="flex flex-wrap gap-1">
                            {flow.triggerGroups.map((tg, index) => (
                                <Badge key={index} variant="secondary">{getTriggerTypeName(tg.triggerType)}</Badge>
                            ))}
                        </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{flow.updatedAt ? formatDistanceToNow(flow.updatedAt.toDate(), { addSuffix: true, locale }) : 'N/A'}</TableCell>
                    <TableCell className="text-right">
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
                              <Link href={`/admin/course-flows/${flow.id}`}>
                                <Edit className="mr-2 h-4 w-4" /> {t('edit')}
                              </Link>
                            </DropdownMenuItem>
                            <AlertDialogTrigger asChild>
                              <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive" disabled={appliedCourses.length > 0}>
                                <Trash2 className="mr-2 h-4 w-4" /> {t('delete')}
                              </DropdownMenuItem>
                            </AlertDialogTrigger>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t('are_you_sure')}</AlertDialogTitle>
                            <AlertDialogDescription>
                              {t('cf_delete_confirm_desc')}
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
                )})
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    <p className="text-muted-foreground">{t('cf_not_found')}</p>
                    <p className="text-muted-foreground">{t('cf_get_started')}</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      <CardFooter>
        <div className="flex items-center justify-between w-full">
            <div className="text-xs text-muted-foreground">
                Hiển thị từ {flows.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} đến {Math.min(currentPage * rowsPerPage, flows.length)} trên {flows.length} kết quả
            </div>
            <div className="flex items-center gap-2">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                >
                    Trang trước
                </Button>
                 <span className="text-sm font-medium">
                    Trang {currentPage} / {totalPages > 0 ? totalPages : 1}
                 </span>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages || totalPages === 0}
                >
                    Trang sau
                </Button>
            </div>
        </div>
      </CardFooter>
    </Card>
    </TooltipProvider>
  );
}
