'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getSubmissions, updateSubmissionStatus, QuizSubmission } from '@/firebase/submissions';
import { getQuizByIdViaFunction, Quiz } from '@/firebase/quizzes';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, startOfDay, endOfDay, formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Eye, Check, X, Loader2, Calendar as CalendarIcon } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { DateRange } from 'react-day-picker';

export default function SubmissionsPage() {
  const { t, language } = useTranslation();
  const { user, role, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const locale = language === 'vi' ? vi : enUS;

  const [submissions, setSubmissions] = useState<QuizSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [viewingSubmission, setViewingSubmission] = useState<QuizSubmission | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [isDialogLoading, setIsDialogLoading] = useState(false);

  // Filter states
  const [quizFilter, setQuizFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const getBilingualValue = (field: any) => {
    if (!field) return '';
    if (typeof field === 'string') return field;
    if (typeof field === 'object' && field !== null) {
      return field[language] || field.vi || '';
    }
    return '';
  };
  
  const fetchData = useCallback(async () => {
    if (!user || (role !== 'admin' && role !== 'teacher')) return;
    setLoading(true);
    try {
      const fetchedSubmissions = await getSubmissions();
      setSubmissions(fetchedSubmissions);
    } catch (error) {
      console.error("Failed to fetch data:", error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: t('submissions_load_error'),
      });
    } finally {
      setLoading(false);
    }
  }, [user, role, toast, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  const uniqueQuizzesInSubmissions = useMemo(() => {
    const quizzes = new Map<string, { id: string, title: any }>();
    submissions.forEach(submission => {
        if (!quizzes.has(submission.quizId)) {
            quizzes.set(submission.quizId, { id: submission.quizId, title: submission.quizTitle });
        }
    });
    return Array.from(quizzes.values());
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    return submissions.filter(submission => {
        const quizMatch = quizFilter === 'all' || submission.quizId === quizFilter;
        const statusMatch = statusFilter === 'all' || submission.status === statusFilter;
        
        let dateMatch = true;
        if (submission.submittedAt?.toDate) {
            const submissionDate = submission.submittedAt.toDate();
            if (startDate) {
                dateMatch = submissionDate >= startOfDay(startDate);
            }
            if (endDate) {
                dateMatch = dateMatch && submissionDate <= endOfDay(endDate);
            }
        } else {
            dateMatch = false; // Or handle as per your logic if date can be invalid
        }


        return quizMatch && statusMatch && dateMatch;
    });
  }, [submissions, quizFilter, statusFilter, startDate, endDate]);
  
  const paginatedSubmissions = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = startIndex + rowsPerPage;
    return filteredSubmissions.slice(startIndex, endIndex);
  }, [filteredSubmissions, currentPage, rowsPerPage]);

  const totalPages = Math.ceil(filteredSubmissions.length / rowsPerPage);

  const handleOpenDetails = async (submission: QuizSubmission) => {
    setViewingSubmission(submission);
    setIsDialogLoading(true);
    try {
        const { quiz } = await getQuizByIdViaFunction(submission.quizId);
        setActiveQuiz(quiz);
    } catch (error) {
        console.error("Failed to fetch quiz for submission details:", error);
        toast({ variant: 'destructive', title: t('error'), description: 'Could not load quiz details.'});
    } finally {
        setIsDialogLoading(false);
    }
  }

  const handleUpdateStatus = async (submissionId: string, status: 'approved' | 'rejected') => {
    setIsUpdating(submissionId);
    try {
      await updateSubmissionStatus(submissionId, status, user!.uid);
      toast({
        title: t('success'),
        description: t('submission_status_updated', { status: t(status) }),
      });
      fetchData(); // Refresh the list
      if (status === 'approved') {
          await fetchEnrolledCourses(); // Refresh enrollment status on client
      }
    } catch (error) {
      console.error(`Failed to ${status} submission:`, error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: t('submission_status_update_error'),
      });
    } finally {
        setIsUpdating(null);
    }
  };


  const getStatusVariant = (status: QuizSubmission['status']) => {
    switch (status) {
      case 'approved': return 'default';
      case 'rejected': return 'destructive';
      case 'pending-approval': return 'secondary';
      default: return 'outline';
    }
  };
  
  const getStatusText = (status: QuizSubmission['status']) => {
      switch (status) {
        case 'approved': return t('status_approved');
        case 'rejected': return t('status_rejected');
        case 'pending-approval': return t('status_pending_approval');
        case 'auto-passed': return t('status_auto_passed');
        default: return t('status_submitted');
      }
  }

  const isVideoUrl = (text: any): text is string => {
    return typeof text === 'string' && text.includes('firebasestorage.googleapis.com');
  };

  const getAnswerText = (ans: any) => {
      if (!activeQuiz) return ans.answer;
      
      const question = activeQuiz.questions.find(q => {
        const questionTextFromQuiz = getBilingualValue(q.text);
        // ans.questionText is now guaranteed to be a string
        return questionTextFromQuiz === ans.questionText;
      });

      if (!question) return ans.answer;

      if (question.type === 'single-choice' && question.options) {
          const selectedOptionIndex = parseInt(ans.answer, 10);
          if (!isNaN(selectedOptionIndex) && question.options[selectedOptionIndex]) {
              return getBilingualValue(question.options[selectedOptionIndex].text);
          }
      }
      return ans.answer;
  };

  return (
    <>
    <Card>
      <CardHeader>
        <CardTitle>{t('submissions_title')}</CardTitle>
        <CardDescription>{t('submissions_description')}</CardDescription>
      </CardHeader>
      <CardContent>
         <div className="flex flex-wrap items-center gap-4 mb-6">
            <Select value={quizFilter} onValueChange={setQuizFilter}>
                <SelectTrigger className="w-full sm:w-[200px]">
                    <SelectValue placeholder="Lọc theo bài quiz" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Tất cả bài quiz</SelectItem>
                    {uniqueQuizzesInSubmissions.map(quiz => (
                        <SelectItem key={quiz.id} value={quiz.id}>{getBilingualValue(quiz.title)}</SelectItem>
                    ))}
                </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Lọc theo trạng thái" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Tất cả trạng thái</SelectItem>
                    <SelectItem value="pending-approval">Chờ duyệt</SelectItem>
                    <SelectItem value="approved">Đã duyệt</SelectItem>
                    <SelectItem value="rejected">Bị từ chối</SelectItem>
                    <SelectItem value="auto-passed">Tự động qua</SelectItem>
                </SelectContent>
            </Select>
            
            <div className="flex gap-2">
                 <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            id="start-date"
                            variant={"outline"}
                            className="w-[150px] justify-start text-left font-normal"
                        >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {startDate ? format(startDate, "LLL dd, y") : <span>Ngày bắt đầu</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                            initialFocus
                            mode="single"
                            selected={startDate}
                            onSelect={setStartDate}
                            numberOfMonths={1}
                        />
                    </PopoverContent>
                </Popover>
                 <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            id="end-date"
                            variant={"outline"}
                            className="w-[150px] justify-start text-left font-normal"
                        >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {endDate ? format(endDate, "LLL dd, y") : <span>Ngày kết thúc</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                            initialFocus
                            mode="single"
                            selected={endDate}
                            onSelect={setEndDate}
                            numberOfMonths={1}
                        />
                    </PopoverContent>
                </Popover>
            </div>
        </div>


        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('student')}</TableHead>
                <TableHead>{t('quiz_table_header_quiz')}</TableHead>
                <TableHead>{t('date_submitted_header')}</TableHead>
                <TableHead>{t('status_header')}</TableHead>
                <TableHead>Kết quả</TableHead>
                <TableHead className="text-right">{t('actions_header')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: rowsPerPage }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-10 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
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
                          <AvatarFallback>{getInitials(submission.userName)}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium">{submission.userName}</span>
                      </div>
                    </TableCell>
                    <TableCell>{getBilingualValue(submission.quizTitle)}</TableCell>
                    <TableCell>{submission.submittedAt?.toDate ? formatDistanceToNow(submission.submittedAt.toDate(), { addSuffix: true, locale }) : 'N/A'}</TableCell>
                    <TableCell>
                      <Badge variant={getStatusVariant(submission.status)}>{getStatusText(submission.status)}</Badge>
                    </TableCell>
                    <TableCell>
                        {(submission.status === 'auto-passed' || submission.status === 'rejected' || submission.status === 'approved') &&
                         typeof submission.correctCount === 'number' && typeof submission.totalQuestions === 'number' && submission.totalQuestions > 0 ? (
                            <span className="font-medium text-sm">
                                {submission.correctCount} / {submission.totalQuestions}
                            </span>
                        ) : (
                            <span className="text-sm text-muted-foreground">-</span>
                        )}
                    </TableCell>
                    <TableCell className="text-right">
                      {submission.status === 'pending-approval' ? (
                        <div className="flex gap-2 justify-end">
                            <Button variant="outline" size="sm" onClick={() => handleOpenDetails(submission)} disabled={!!isUpdating}><Eye className="mr-2 h-4 w-4" /> {t('view')}</Button>
                            <Button variant="secondary" size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => handleUpdateStatus(submission.id, 'approved')} disabled={!!isUpdating}>
                                {isUpdating === submission.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4" />} {t('approve')}
                            </Button>
                            <Button variant="destructive" size="sm" onClick={() => handleUpdateStatus(submission.id, 'rejected')} disabled={!!isUpdating}><X className="mr-2 h-4 w-4" /> {t('reject')}</Button>
                        </div>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => handleOpenDetails(submission)}><Eye className="mr-2 h-4 w-4" /> {t('view')}</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center">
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
    
    <Dialog open={!!viewingSubmission} onOpenChange={(isOpen) => { if (!isOpen) { setViewingSubmission(null); setActiveQuiz(null); } }}>
        <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
                <DialogTitle>{t('submission_details_title')}</DialogTitle>
                <DialogDescription>
                    {t('submission_details_description', { userName: viewingSubmission?.userName || '', quizTitle: getBilingualValue(viewingSubmission?.quizTitle) || '' })}
                </DialogDescription>
            </DialogHeader>
            {isDialogLoading ? (
                <div className="h-48 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            ) : viewingSubmission && activeQuiz ? (
                <ScrollArea className="max-h-[60vh] pr-4">
                    <div className="space-y-4 py-4">
                        {viewingSubmission.answers.map((ans, index) => (
                            <div key={index} className="p-4 border rounded-lg bg-muted/50">
                                <p className="font-semibold text-sm">{index + 1}. {ans.questionText}</p>
                                <div className="mt-2 p-3 rounded-md bg-background text-sm">
                                    {isVideoUrl(ans.answer) ? (
                                        <div className="aspect-video w-full">
                                            <video controls src={ans.answer} className="w-full h-full rounded-lg bg-black">
                                                Your browser does not support the video tag.
                                            </video>
                                        </div>
                                    ) : typeof ans.answer === 'object' && ans.answer !== null ? (
                                        Object.entries(ans.answer)
                                            .filter(([, value]) => value === true)
                                            .map(([key]) => <div key={key}>- {t('option_selected', {index: parseInt(key) + 1})}</div>)
                                    ) : (
                                        <p className="whitespace-pre-wrap">{getAnswerText(ans)}</p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </ScrollArea>
            ) : (
                <div className="h-48 flex items-center justify-center text-destructive">
                    Could not load submission details.
                </div>
            )}
             <DialogFooter>
                <Button onClick={() => setViewingSubmission(null)}>{t('close')}</Button>
             </DialogFooter>
        </DialogContent>
    </Dialog>
    </>
  );
}
