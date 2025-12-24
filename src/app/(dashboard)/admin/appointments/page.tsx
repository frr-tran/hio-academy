'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getAppointments, updateAppointmentStatus, Appointment } from '@/firebase/appointments';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, X, Loader2, Clock, CheckCircle, XCircle } from 'lucide-react';

export default function AppointmentsPage() {
  const { t, language } = useTranslation();
  const { user, role } = useAuth();
  const { toast } = useToast();
  const locale = language === 'vi' ? vi : enUS;

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!user || (role !== 'admin' && role !== 'teacher')) return;
    setLoading(true);
    try {
      const fetchedAppointments = await getAppointments();
      setAppointments(fetchedAppointments);
    } catch (error) {
      console.error("Failed to fetch appointments:", error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: "Không thể tải danh sách lịch hẹn."
      });
    } finally {
      setLoading(false);
    }
  }, [user, role, toast, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleUpdateStatus = async (appointmentId: string, status: 'approved' | 'rejected') => {
    setIsUpdating(appointmentId);
    try {
      await updateAppointmentStatus(appointmentId, status);
      toast({
        title: "Thành công!",
        description: `Lịch hẹn đã được ${status === 'approved' ? 'phê duyệt' : 'từ chối'}.`,
      });
      fetchData(); // Refresh the list
    } catch (error) {
      console.error(`Failed to ${status} appointment:`, error);
      toast({
        variant: 'destructive',
        title: "Lỗi",
        description: "Không thể cập nhật trạng thái lịch hẹn."
      });
    } finally {
      setIsUpdating(null);
    }
  };

  const getStatusBadge = (status: Appointment['status']) => {
    switch (status) {
      case 'pending':
        return <Badge variant="secondary"><Clock className="mr-1 h-3 w-3" />Đang chờ duyệt</Badge>;
      case 'approved':
        return <Badge><CheckCircle className="mr-1 h-3 w-3" />Đã được duyệt</Badge>;
      case 'rejected':
        return <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" />Đã bị từ chối</Badge>;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quản lý Lịch hẹn</CardTitle>
        <CardDescription>Xem và duyệt các yêu cầu đặt lịch tư vấn từ học viên.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Học viên</TableHead>
                <TableHead>Khóa học</TableHead>
                <TableHead>Thời gian yêu cầu</TableHead>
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
                    <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-24 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : appointments.length > 0 ? (
                appointments.map(appointment => (
                  <TableRow key={appointment.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9">
                          <AvatarImage src={`https://picsum.photos/seed/${appointment.studentId}/40/40`} />
                          <AvatarFallback>{getInitials(appointment.studentName)}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium">{appointment.studentName}</span>
                      </div>
                    </TableCell>
                    <TableCell>{appointment.courseTitle}</TableCell>
                    <TableCell>{format(appointment.requestedSlot, 'HH:mm, dd/MM/yyyy', { locale })}</TableCell>
                    <TableCell>{getStatusBadge(appointment.status)}</TableCell>
                    <TableCell className="text-right">
                      {appointment.status === 'pending' ? (
                        <div className="flex gap-2 justify-end">
                          <Button variant="secondary" size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => handleUpdateStatus(appointment.id!, 'approved')} disabled={!!isUpdating}>
                            {isUpdating === appointment.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4" />} Duyệt
                          </Button>
                          <Button variant="destructive" size="sm" onClick={() => handleUpdateStatus(appointment.id!, 'rejected')} disabled={!!isUpdating}>
                            <X className="mr-2 h-4 w-4" /> Từ chối
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Đã xử lý</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-24 text-center">
                    Chưa có lịch hẹn nào.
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
