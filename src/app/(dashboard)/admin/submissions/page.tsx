'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getSubmissions, QuizSubmission } from '@/firebase/submissions';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Eye, Check, X } from 'lucide-react';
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

export default function SubmissionsPage() {
  const { t, language } = useTranslation();
  const { user, role } = useAuth();
  const { toast } = useToast();
  const locale = language === 'vi' ? vi : enUS;

  const [submissions, setSubmissions] = useState<QuizSubmission[]>([]);
  const [loading, setLoading] = useState(true);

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
        default: return 'Đã nộp';
      }
  }

  return (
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
                    <TableCell className="text-right"><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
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
                            <Button variant="outline" size="sm"><Eye className="mr-2 h-4 w-4" /> Xem</Button>
                            <Button variant="secondary" size="sm" className="bg-green-600 hover:bg-green-700 text-white"><Check className="mr-2 h-4 w-4" /> Duyệt</Button>
                            <Button variant="destructive" size="sm"><X className="mr-2 h-4 w-4" /> Từ chối</Button>
                        </div>
                      ) : (
                        <Button variant="outline" size="sm"><Eye className="mr-2 h-4 w-4" /> Xem</Button>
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
  );
}
