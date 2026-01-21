'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, X, Loader2, Eye, File as FileIcon } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getAllCourses, Course } from '@/firebase/courses';
import { SubmissionWithDetails, getSubmissions, updateSubmissionStatus, SubmissionTemplate, getSubmissionTemplateById } from '@/firebase/submissions';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  AlertDialogCancel,
  AlertDialogFooter
} from '@/components/ui/alert-dialog';


export default function SubmissionsPage() {
    const { t, language } = useTranslation();
    const { toast } = useToast();
    const locale = language === 'vi' ? vi : enUS;

    const [allSubmissions, setAllSubmissions] = useState<SubmissionWithDetails[]>([]);
    const [allCourses, setAllCourses] = useState<Course[]>([]);
    const [loading, setLoading] = useState(true);
    const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);

    const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
    const [courseFilter, setCourseFilter] = useState('all');
    const [typeFilter, setTypeFilter] = useState<'all' | 'normal' | 'evaluation'>('all');

    const [selectedSubmission, setSelectedSubmission] = useState<SubmissionWithDetails | null>(null);
    const [selectedTemplate, setSelectedTemplate] = useState<SubmissionTemplate | null>(null);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [submissions, courses] = await Promise.all([
                getSubmissions(statusFilter),
                getAllCourses()
            ]);
            setAllSubmissions(submissions);
            setAllCourses(courses);
        } catch (error) {
            console.error("Failed to fetch submissions:", error);
            toast({
                variant: 'destructive',
                title: t('error'),
                description: t('submissions_load_error')
            });
        } finally {
            setLoading(false);
        }
    }, [statusFilter, toast, t]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);
    
    const getDisplayValue = (field: any) => {
        if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
            return field[language] || field.vi;
        }
        return field || '';
    };

    const filteredSubmissions = useMemo(() => {
        return allSubmissions.filter(submission => {
            const courseMatch = courseFilter === 'all' || submission.courseId === courseFilter;
            const typeMatch = typeFilter === 'all' || submission.templateType === typeFilter;
            return courseMatch && typeMatch;
        });
    }, [allSubmissions, courseFilter, typeFilter]);

    const paginatedSubmissions = useMemo(() => {
        const startIndex = (currentPage - 1) * rowsPerPage;
        const endIndex = startIndex + rowsPerPage;
        return filteredSubmissions.slice(startIndex, endIndex);
    }, [filteredSubmissions, currentPage, rowsPerPage]);

    const totalPages = Math.ceil(filteredSubmissions.length / rowsPerPage);
    
    const handleUpdateStatus = async (submission: SubmissionWithDetails, newStatus: 'approved' | 'rejected', reviewerId: string) => {
        setUpdatingStatus(submission.id);
        try {
            await updateSubmissionStatus(submission.courseId, submission.id, newStatus, reviewerId);
            toast({
                title: t('submission_status_updated', { status: t(newStatus) }),
            });
            fetchData(); // Refresh list
        } catch (error) {
            console.error("Failed to update status:", error);
            toast({ variant: 'destructive', title: t('error'), description: t('submission_status_update_error') });
        } finally {
            setUpdatingStatus(null);
        }
    };
    
    const viewDetails = async (submission: SubmissionWithDetails) => {
        setSelectedSubmission(submission);
        try {
            const template = await getSubmissionTemplateById(submission.templateId);
            setSelectedTemplate(template || null);
        } catch (error) {
            console.error("Failed to fetch template details:", error);
            setSelectedTemplate(null);
        }
        setIsDetailsOpen(true);
    };

    const getStatusBadge = (status: SubmissionWithDetails['status']) => {
        switch (status) {
            case 'pending':
                return <Badge variant="secondary">{t('status_pending_approval')}</Badge>;
            case 'approved':
            case 'auto-passed':
                return <Badge>{t('status_approved')}</Badge>;
            case 'rejected':
                return <Badge variant="destructive">{t('status_rejected')}</Badge>;
            default:
                return <Badge variant="outline">{t('status_submitted')}</Badge>;
        }
    };

    const allFieldsInTemplate = useMemo(() => {
        if (!selectedTemplate) return [];
        return [
            ...(selectedTemplate.fields || []),
            ...(selectedTemplate.fieldGroups || []).flatMap(g => g.fields)
        ];
    }, [selectedTemplate]);

    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle>{t('submission_title')}</CardTitle>
                    <CardDescription>{t('submission_desc')}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-wrap items-center gap-4 mb-6">
                        <Select value={courseFilter} onValueChange={(value) => { setCourseFilter(value); setCurrentPage(1); }}>
                            <SelectTrigger className="w-full sm:w-[240px]">
                                <SelectValue placeholder={t('filter_by_course')} />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">{t('all_courses')}</SelectItem>
                                {allCourses.map(course => (
                                    <SelectItem key={course.id} value={course.id}>{getDisplayValue(course.title)}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select value={statusFilter} onValueChange={(value) => { setStatusFilter(value as any); setCurrentPage(1); }}>
                            <SelectTrigger className="w-full sm:w-[180px]">
                                <SelectValue placeholder={t('filter_by_status')} />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">{t('all_statuses')}</SelectItem>
                                <SelectItem value="pending">{t('status_pending_approval')}</SelectItem>
                                <SelectItem value="approved">{t('status_approved')}</SelectItem>
                                <SelectItem value="rejected">{t('status_rejected')}</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={typeFilter} onValueChange={(value) => { setTypeFilter(value as any); setCurrentPage(1); }}>
                            <SelectTrigger className="w-full sm:w-[180px]">
                                <SelectValue placeholder="Lọc theo loại form" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tất cả các loại</SelectItem>
                                <SelectItem value="normal">Bài nộp thường</SelectItem>
                                <SelectItem value="evaluation">Form đánh giá</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t('student_header')}</TableHead>
                                    <TableHead>{t('course_header')}</TableHead>
                                    <TableHead>{t('date_submitted_header')}</TableHead>
                                    <TableHead>{t('status_header')}</TableHead>
                                    <TableHead className="text-right">{t('actions_header')}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    Array.from({ length: 5 }).map((_, i) => (
                                        <TableRow key={i}>
                                            <TableCell><Skeleton className="h-10 w-40" /></TableCell>
                                            <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                                            <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                                            <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                                            <TableCell className="text-right"><Skeleton className="h-8 w-24 ml-auto" /></TableCell>
                                        </TableRow>
                                    ))
                                ) : paginatedSubmissions.length > 0 ? (
                                    paginatedSubmissions.map(submission => (
                                        <TableRow key={submission.id}>
                                            <TableCell>
                                                <div className="flex items-center gap-3">
                                                    <Avatar className="h-9 w-9">
                                                        <AvatarImage src={`https://picsum.photos/seed/${submission.userId}/40/40`} />
                                                        <AvatarFallback>{getInitials(submission.studentName)}</AvatarFallback>
                                                    </Avatar>
                                                    <span className="font-medium">{submission.studentName}</span>
                                                </div>
                                            </TableCell>
                                            <TableCell>{getDisplayValue(submission.courseTitle)}</TableCell>
                                            <TableCell>{format(submission.submittedAt.toDate(), 'dd/MM/yyyy, HH:mm', { locale })}</TableCell>
                                            <TableCell>{getStatusBadge(submission.status)}</TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="outline" size="sm" onClick={() => viewDetails(submission)}>
                                                    <Eye className="mr-2 h-4 w-4" /> {t('view')}
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-24 text-center">
                                            {t('no_submissions_yet')}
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
                            Hiển thị từ {filteredSubmissions.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} đến {Math.min(currentPage * rowsPerPage, filteredSubmissions.length)} trên {filteredSubmissions.length} kết quả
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

             <AlertDialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
                <AlertDialogContent className="sm:max-w-2xl">
                     {selectedSubmission && (
                        <>
                            <AlertDialogHeader>
                                <AlertDialogTitle>{t('submission_details_title')}</AlertDialogTitle>
                                <AlertDialogDescription>
                                    {t('submission_details_description', { userName: selectedSubmission.studentName, quizTitle: getDisplayValue(selectedSubmission.templateTitle)})}
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <div className="max-h-[60vh] overflow-y-auto p-1 pr-4 space-y-4">
                                {Object.entries(selectedSubmission.answers).map(([fieldId, answer]) => {
                                    const fieldDef = allFieldsInTemplate.find(f => f.id === fieldId);
                                    const questionLabel = fieldDef ? getDisplayValue(fieldDef.label) : fieldId;
                                    const isUrl = typeof answer === 'string' && (answer.startsWith('http://') || answer.startsWith('https://'));
                                    
                                    return (
                                        <div key={fieldId} className="space-y-1">
                                            <p className="font-semibold text-sm">{questionLabel}</p>
                                            {isUrl ? (
                                                 <a href={answer} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                                                    <FileIcon className="h-4 w-4" /> {t('view_file')}
                                                 </a>
                                            ) : (
                                                <p className="text-sm p-3 bg-muted rounded-md">{answer || 'N/A'}</p>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                            <AlertDialogFooter>
                                <AlertDialogCancel onClick={() => setIsDetailsOpen(false)}>{t('close')}</AlertDialogCancel>
                                {selectedSubmission.status === 'pending' && (
                                    <>
                                        <Button 
                                            variant="destructive" 
                                            onClick={() => handleUpdateStatus(selectedSubmission, 'rejected', '')}
                                            disabled={!!updatingStatus}
                                        >
                                            {updatingStatus === selectedSubmission.id ? <Loader2 className="animate-spin" /> : <X className="mr-2 h-4 w-4" />}
                                            {t('reject')}
                                        </Button>
                                        <Button 
                                            onClick={() => handleUpdateStatus(selectedSubmission, 'approved', '')}
                                            disabled={!!updatingStatus}
                                        >
                                             {updatingStatus === selectedSubmission.id ? <Loader2 className="animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                                            {t('approve')}
                                        </Button>
                                    </>
                                )}
                            </AlertDialogFooter>
                        </>
                    )}
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
