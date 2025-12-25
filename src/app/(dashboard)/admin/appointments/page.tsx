'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getAppointments, updateAppointmentStatus, Appointment, updateCallStatus } from '@/firebase/appointments';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, X, Loader2, Clock, CheckCircle, XCircle, Video, Phone, PhoneOff } from 'lucide-react';
import Link from 'next/link';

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
  
  const handleCallStatusUpdate = async (appointment: Appointment, callStatus: 'passed' | 'failed') => {
    if (!appointment.id) return;
    setIsUpdating(appointment.id);
    try {
      await updateCallStatus(appointment.id, callStatus, appointment.courseId, appointment.studentId);
      toast({
        title: "Thành công!",
        description: `Trạng thái cuộc gọi đã được cập nhật.`,
      });
      fetchData();
    } catch (error) {
       console.error(`Failed to update call status:`, error);
       toast({
        variant: 'destructive',
        title: "Lỗi",
        description: "Không thể cập nhật trạng thái cuộc gọi."
      });
    } finally {
        setIsUpdating(null);
    }
  }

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

  const getCallStatusBadge = (status: Appointment['callStatus']) => {
    switch(status) {
        case 'passed':
            return <Badge><CheckCircle className="mr-1 h-3 w-3" />Hoàn thành</Badge>;
        case 'failed':
            return <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" />Thất bại</Badge>;
        default:
            return <Badge variant="outline">Chưa gọi</Badge>
    }
  }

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
                <TableHead>Cuộc gọi</TableHead>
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
                    <TableCell>{getCallStatusBadge(appointment.callStatus)}</TableCell>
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
                      ) : appointment.status === 'approved' ? (
                         <div className="flex gap-2 justify-end">
                            <Button asChild variant="outline" size="sm" disabled={!appointment.callLink}>
                                <Link href={appointment.callLink || '#'}>
                                    <Video className="mr-2 h-4 w-4" /> Bắt đầu gọi
                                </Link>
                            </Button>
                            {appointment.callStatus !== 'passed' && (
                                <Button size="sm" onClick={() => handleCallStatusUpdate(appointment, 'passed')} disabled={isUpdating === appointment.id}>
                                    <Phone className="mr-2 h-4 w-4"/> Đánh dấu thành công
                                </Button>
                            )}
                            {appointment.callStatus !== 'failed' && (
                                <Button variant="destructive" size="sm" onClick={() => handleCallStatusUpdate(appointment, 'failed')} disabled={isUpdating === appointment.id}>
                                    <PhoneOff className="mr-2 h-4 w-4"/> Đánh dấu thất bại
                                </Button>
                            )}
                         </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Đã xử lý</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center">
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
