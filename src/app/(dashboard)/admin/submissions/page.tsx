
'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getSubmissions, updateSubmissionStatus, QuizSubmission } from '@/firebase/submissions';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Eye, Check, X, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from '@/components/ui/scroll-area';

export default function SubmissionsPage() {
  const { t, language } = useTranslation();
  const { user, role, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const locale = language === 'vi' ? vi : enUS;

  const [submissions, setSubmissions] = useState<QuizSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [viewingSubmission, setViewingSubmission] = useState<QuizSubmission | null>(null);

  const fetchData = useCallback(async () => {
    if (!user || (role !== 'admin' && role !== 'teacher')) return;
    setLoading(true);
    try {
      const fetchedSubmissions = await getSubmissions();
      setSubmissions(fetchedSubmissions);
    } catch (error) {
      console.error("Failed to fetch submissions:", error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: "Không thể tải danh sách bài nộp."
      });
    } finally {
      setLoading(false);
    }
  }, [user, role, toast, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleUpdateStatus = async (submissionId: string, status: 'approved' | 'rejected') => {
    setIsUpdating(submissionId);
    try {
      await updateSubmissionStatus(submissionId, status, user!.uid);
      toast({
        title: "Thành công!",
        description: `Bài nộp đã được ${status === 'approved' ? 'phê duyệt' : 'từ chối'}.`,
      });
      fetchData(); // Refresh the list
      if (status === 'approved') {
          await fetchEnrolledCourses(); // Refresh enrollment status on client
      }
    } catch (error) {
      console.error(`Failed to ${status} submission:`, error);
      toast({
        variant: 'destructive',
        title: "Lỗi",
        description: "Không thể cập nhật trạng thái bài nộp."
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
        case 'approved': return 'Đã duyệt';
        case 'rejected': return 'Bị từ chối';
        case 'pending-approval': return 'Chờ duyệt';
        case 'auto-passed': return 'Tự động qua';
        default: return 'Đã nộp';
      }
  }

  const isVideoUrl = (text: any): text is string => {
    return typeof text === 'string' && text.includes('firebasestorage.googleapis.com');
  };

  return (
    <>
    <Card>
      <CardHeader>
        <CardTitle>Xem bài nộp</CardTitle>
        <CardDescription>Xem và duyệt các bài kiểm tra được nộp bởi học viên.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Học viên</TableHead>
                <TableHead>Bài kiểm tra</TableHead>
                <TableHead>Ngày nộp</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-10 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-24 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : submissions.length > 0 ? (
                submissions.map(submission => (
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
                    <TableCell>{submission.quizTitle}</TableCell>
                    <TableCell>{formatDistanceToNow(submission.submittedAt.toDate(), { addSuffix: true, locale })}</TableCell>
                    <TableCell>
                      <Badge variant={getStatusVariant(submission.status)}>{getStatusText(submission.status)}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {submission.status === 'pending-approval' ? (
                        <div className="flex gap-2 justify-end">
                            <Button variant="outline" size="sm" onClick={() => setViewingSubmission(submission)} disabled={!!isUpdating}><Eye className="mr-2 h-4 w-4" /> Xem</Button>
                            <Button variant="secondary" size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => handleUpdateStatus(submission.id, 'approved')} disabled={!!isUpdating}>
                                {isUpdating === submission.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4" />} Duyệt
                            </Button>
                            <Button variant="destructive" size="sm" onClick={() => handleUpdateStatus(submission.id, 'rejected')} disabled={!!isUpdating}><X className="mr-2 h-4 w-4" /> Từ chối</Button>
                        </div>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => setViewingSubmission(submission)}><Eye className="mr-2 h-4 w-4" /> Xem</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    Chưa có bài nộp nào.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
    
    <Dialog open={!!viewingSubmission} onOpenChange={(isOpen) => !isOpen && setViewingSubmission(null)}>
        <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
                <DialogTitle>Chi tiết bài nộp</DialogTitle>
                <DialogDescription>
                    Xem lại câu trả lời của {viewingSubmission?.userName} cho bài kiểm tra "{viewingSubmission?.quizTitle}".
                </DialogDescription>
            </DialogHeader>
            {viewingSubmission && (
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
                                            .map(([key]) => <div key={key}>- Lựa chọn {parseInt(key) + 1}</div>)
                                    ) : (
                                        <p className="whitespace-pre-wrap">{ans.answer}</p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </ScrollArea>
            )}
             <DialogFooter>
                <Button onClick={() => setViewingSubmission(null)}>Đóng</Button>
             </DialogFooter>
        </DialogContent>
    </Dialog>
    </>
  );
}
