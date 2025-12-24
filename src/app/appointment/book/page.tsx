'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { getCourseById, Course } from '@/firebase/courses';
import { createAppointment, getAppointmentForCourse, Appointment } from '@/firebase/appointments';
import { Loader2, ArrowLeft, Clock, CheckCircle, XCircle, Video } from 'lucide-react';
import { addDays, format, isBefore } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import React, { useState, useEffect, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';

function AppointmentBooking() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile } = useAuth();
  const { toast } = useToast();

  const [course, setCourse] = useState<Course | null>(null);
  const [existingAppointment, setExistingAppointment] = useState<Appointment | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [courseId, setCourseId] = useState<string | null>(null);
  
  useEffect(() => {
    setCourseId(searchParams.get('courseId'));
  }, [searchParams]);

  const checkExistingAppointment = useCallback(async () => {
    if (!user || !courseId) return;
    setIsLoading(true);
    try {
        const appointment = await getAppointmentForCourse(user.uid, courseId);
        setExistingAppointment(appointment);
        const courseData = await getCourseById(courseId);
        if (!courseData) {
            toast({ variant: 'destructive', title: 'Lỗi', description: 'Không tìm thấy thông tin khóa học.' });
            router.push('/courses');
            return;
        }
        setCourse(courseData);
    } catch (error) {
        console.error("Lỗi kiểm tra lịch hẹn:", error);
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể tải thông tin lịch hẹn.' });
    } finally {
        setIsLoading(false);
    }
  }, [user, courseId, router, toast]);

  useEffect(() => {
    if (user && courseId) {
        checkExistingAppointment();
    } else if(!user) {
        setIsLoading(false);
    }
  }, [user, courseId, checkExistingAppointment]);
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const availableTimes = ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];

  const handleBookAppointment = async () => {
    if (!user || !profile || !course || !selectedDate || !selectedTime) {
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Vui lòng chọn ngày và giờ.' });
      return;
    }
    setIsSubmitting(true);
    
    const [hours, minutes] = selectedTime.split(':').map(Number);
    const requestedSlot = new Date(selectedDate);
    requestedSlot.setHours(hours, minutes, 0, 0);

    try {
      await createAppointment({
        studentId: user.uid,
        studentName: profile.name,
        courseId: course.id,
        courseTitle: typeof course.title === 'string' ? course.title : course.title.vi,
        teacherId: course.createdBy, // Assuming the course creator is the teacher
        requestedSlot: requestedSlot,
        status: 'pending',
      });

      toast({
        title: 'Đã gửi yêu cầu!',
        description: 'Yêu cầu đặt lịch của bạn đã được gửi. Vui lòng chờ giáo viên xác nhận.',
      });
      // Re-fetch the appointment status
      checkExistingAppointment();
    } catch (error) {
      console.error("Lỗi đặt lịch hẹn:", error);
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể đặt lịch hẹn. Vui lòng thử lại.' });
    } finally {
      setIsSubmitting(false);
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

  if (isLoading) {
    return (
        <Card>
            <CardHeader>
                <Skeleton className="h-8 w-3/4 mx-auto" />
            </CardHeader>
            <CardContent className="flex justify-center items-center h-48">
                <Loader2 className="h-8 w-8 animate-spin"/>
            </CardContent>
        </Card>
    )
  }

  if (existingAppointment && existingAppointment.status !== 'rejected') {
    return (
        <Card>
             <CardHeader>
                <Button variant="ghost" onClick={() => router.back()} className="absolute top-4 left-4">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Quay lại
                </Button>
                <CardTitle className="text-center pt-12">Trạng thái lịch hẹn</CardTitle>
                <CardDescription className="text-center">
                    Bạn đã có một yêu cầu đặt lịch cho khóa học này.
                </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center space-y-4 text-center">
                 {getStatusBadge(existingAppointment.status)}
                <p>Khóa học: <strong>{course ? (typeof course.title === 'string' ? course.title : course.title.vi) : ''}</strong></p>
                <p>Thời gian yêu cầu: <strong>{format(existingAppointment.requestedSlot, 'HH:mm, dd/MM/yyyy')}</strong></p>
                {existingAppointment.status === 'pending' && <p className="text-muted-foreground">Vui lòng chờ giáo viên xác nhận. Bạn sẽ nhận được thông báo khi có kết quả.</p>}
                {existingAppointment.status === 'approved' && (
                    <div className="space-y-4">
                        <p className="text-green-600 font-semibold">Giáo viên đã xác nhận lịch hẹn của bạn!</p>
                        {existingAppointment.callLink && (
                             <Button asChild>
                                <Link href={existingAppointment.callLink}>
                                    <Video className="mr-2 h-4 w-4" />
                                    Tham gia cuộc gọi
                                </Link>
                            </Button>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <Button variant="ghost" onClick={() => router.back()} className="absolute top-4 left-4">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Quay lại
        </Button>
        <CardTitle className="text-center pt-12">Đặt lịch hẹn tư vấn</CardTitle>
        <CardDescription className="text-center">
          {existingAppointment?.status === 'rejected' && <span className="text-destructive font-semibold">Yêu cầu trước đó của bạn đã bị từ chối. Vui lòng chọn một lịch mới.</span>}
          <br/>
          Chọn một khung giờ phù hợp để gặp giáo viên cho khóa học: {course ? (typeof course.title === 'string' ? course.title : course.title.vi) : <Loader2 className="inline-block h-4 w-4 animate-spin"/>}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid md:grid-cols-2 gap-8">
        <div className="flex justify-center">
            <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                disabled={(date) => isBefore(date, today)}
                className="rounded-md border"
            />
        </div>
        <div className="space-y-4">
            <h4 className="font-semibold">Chọn giờ: {selectedDate ? format(selectedDate, 'dd/MM/yyyy') : ''}</h4>
            <div className="grid grid-cols-3 gap-2">
                {availableTimes.map(time => (
                    <Button
                        key={time}
                        variant={selectedTime === time ? 'default' : 'outline'}
                        onClick={() => setSelectedTime(time)}
                    >
                        {time}
                    </Button>
                ))}
            </div>
        </div>
      </CardContent>
      <CardContent>
         <Button 
            className="w-full" 
            disabled={!selectedDate || !selectedTime || isSubmitting}
            onClick={handleBookAppointment}
        >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Xác nhận đặt lịch
        </Button>
      </CardContent>
    </Card>
  );
}


function AppointmentBookingSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-8 w-3/4 mx-auto" />
        <Skeleton className="h-4 w-1/2 mx-auto" />
      </CardHeader>
      <CardContent className="grid md:grid-cols-2 gap-8">
        <Skeleton className="h-80 w-full" />
        <div className="space-y-4">
          <Skeleton className="h-6 w-1/3" />
          <div className="grid grid-cols-3 gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      </CardContent>
      <CardContent>
        <Skeleton className="h-10 w-full" />
      </CardContent>
    </Card>
  )
}

export default function BookAppointmentPage() {
    return (
        <Suspense fallback={<AppointmentBookingSkeleton />}>
            <AppointmentBooking />
        </Suspense>
    )
}
