
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getAllSubmissions, updateSubmissionStatus, Submission } from '@/firebase/submissions';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, X, Loader2, Clock, CheckCircle, XCircle, FileText } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { getAllUsers, UserProfile } from '@/firebase/auth';
import { getAllCourses, Course } from '@/firebase/courses';
import Link from 'next/link';

export default function SubmissionsPage() {
  const { t, language } = useTranslation();
  const { user, role } = useAuth();
  const { toast } = useToast();
  const locale = language === 'vi' ? vi : enUS;

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [users, setUsers] = useState<Map<string, UserProfile>>(new Map());
  const [courses, setCourses] = useState<Map<string, Course>>(new Map());
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);

  const fetchData = useCallback(async () => {
    if (!user || (role !== 'admin' && role !== 'teacher')) return;
    setLoading(true);
    try {
      const [fetchedSubmissions, fetchedUsers, fetchedCourses] = await Promise.all([
        getAllSubmissions(),
        getAllUsers(),
        getAllCourses(user.uid, role),
      ]);
      
      setSubmissions(fetchedSubmissions);
      setUsers(new Map(fetchedUsers.map(u => [u.uid, u])));
      setCourses(new Map(fetchedCourses.map(c => [c.id, c])));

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
  }, [user, role, toast, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  const getDisplayValue = (field: any) => {
    if (!field) return '';
    if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
      return field[language] || field.vi;
    }
    return field;
  };

  const handleUpdateStatus = async (submission: Submission, status: 'approved' | 'rejected') => {
    if (!user) return;
    setIsUpdating(submission.id);
    try {
      await updateSubmissionStatus(submission.courseId, submission.id, status, user.uid);
      toast({
        title: t('success'),
        description: t('submission_status_updated', { status: t(status) }),
      });
      fetchData();
    } catch (error) {
      console.error(`Failed to ${status} submission:`, error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: t('submission_status_update_error')
      });
    } finally {
      setIsUpdating(null);
    }
  };

  const getStatusBadge = (status: Submission['status']) => {
    switch (status) {
      case 'pending':
        return <Badge variant="secondary"><Clock className="mr-1 h-3 w-3" />{t('status_pending_approval')}</Badge>;
      case 'approved':
        return <Badge><CheckCircle className="mr-1 h-3 w-3" />{t('status_approved')}</Badge>;
      case 'rejected':
        return <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" />{t('status_rejected')}</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('submissions_title')}</CardTitle>
        <CardDescription>{t('submissions_description')}</CardDescription>
      </CardHeader>
      <CardContent>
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
              ) : submissions.length > 0 ? (
                submissions.map(submission => {
                    const student = users.get(submission.userId);
                    const course = courses.get(submission.courseId);
                    return (
                  <TableRow key={submission.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9">
                          <AvatarImage src={`https://picsum.photos/seed/${submission.userId}/40/40`} />
                          <AvatarFallback>{getInitials(student?.name)}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium">{student?.name || 'Unknown User'}</span>
                      </div>
                    </TableCell>
                    <TableCell>{getDisplayValue(course?.title) || 'Unknown Course'}</TableCell>
                    <TableCell>{format(submission.submittedAt.toDate(), 'HH:mm, dd/MM/yyyy', { locale })}</TableCell>
                    <TableCell>{getStatusBadge(submission.status)}</TableCell>
                    <TableCell className="text-right">
                       <Dialog onOpenChange={(isOpen) => !isOpen && setSelectedSubmission(null)}>
                        <DialogTrigger asChild>
                           <Button variant="ghost" size="sm" onClick={() => setSelectedSubmission(submission)}>
                                <FileText className="mr-2 h-4 w-4" />
                                {t('view')}
                            </Button>
                        </DialogTrigger>
                        {submission.status === 'pending' && (
                            <div className="inline-flex gap-2 ml-2">
                                <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => handleUpdateStatus(submission, 'approved')} disabled={isUpdating === submission.id}>
                                    {isUpdating === submission.id ? <Loader2 className="h-4 w-4 animate-spin"/> : <Check className="h-4 w-4" />}
                                </Button>
                                <Button variant="destructive" size="sm" onClick={() => handleUpdateStatus(submission, 'rejected')} disabled={isUpdating === submission.id}>
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                        )}
                         {selectedSubmission?.id === submission.id && (
                            <DialogContent className="max-w-2xl">
                                 <DialogHeader>
                                    <DialogTitle>{t('submission_details_title')}</DialogTitle>
                                    <DialogDescription>{t('submission_details_description', {userName: users.get(selectedSubmission.userId)?.name, quizTitle: getDisplayValue(courses.get(selectedSubmission.courseId)?.title)})}</DialogDescription>
                                 </DialogHeader>
                                 <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
                                    <h4 className="font-semibold">{t('your_answers')}</h4>
                                    {Object.entries(selectedSubmission.answers).map(([fieldId, answer]) => {
                                         const fieldLabel = "Answer";
                                         const isLink = typeof answer === 'string' && (answer.startsWith('http') || answer.startsWith('https://'));
                                        return (
                                            <div key={fieldId} className="space-y-1">
                                                <p className="text-sm font-medium">{fieldLabel}</p>
                                                {isLink ? (
                                                    <a href={answer} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline break-all">{answer}</a>
                                                ) : (
                                                    <p className="text-sm text-muted-foreground p-2 bg-muted rounded-md">{answer}</p>
                                                )}
                                            </div>
                                        )
                                    })}
                                 </div>
                            </DialogContent>
                        )}
                       </Dialog>
                    </TableCell>
                  </TableRow>
                )})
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
    </Card>
  );
}
