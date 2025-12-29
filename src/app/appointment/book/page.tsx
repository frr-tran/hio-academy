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
import { Loader2, ArrowLeft, Clock, CheckCircle, XCircle, Video, MapPin } from 'lucide-react';
import { addDays, format, isBefore, isSameDay } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import React, { useState, useEffect, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { doc, onSnapshot } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { checkAndEnrollUserAfterSubmission } from '@/firebase/quizzes';
import { getCourseFlowById } from '@/firebase/course-flows';
import { getAppointmentSettingById, AppointmentSetting } from '@/firebase/appointment-settings';

function AppointmentBooking() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();

  const [course, setCourse] = useState<Course | null>(null);
  const [existingAppointment, setExistingAppointment] = useState<Appointment | null>(null);
  const [appointmentSetting, setAppointmentSetting] = useState<AppointmentSetting | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [courseId, setCourseId] = useState<string | null>(null);
  
  useEffect(() => {
    setCourseId(searchParams.get('courseId'));
  }, [searchParams]);

  useEffect(() => {
    if (!user || !courseId) {
        setIsLoading(false);
        return;
    };

    let unsubscribe = () => {};
    
    const setupListener = async () => {
        setIsLoading(true);
        try {
            const courseData = await getCourseById(courseId);
            if (!courseData) {
                toast({ variant: 'destructive', title: t('error'), description: t('appointment_course_not_found') });
                router.push('/courses');
                return;
            }
            setCourse(courseData);

            if (courseData.courseFlowId) {
                const flow = await getCourseFlowById(courseData.courseFlowId);
                const appointmentAction = flow?.triggerGroups.flatMap(tg => tg.actions).find(a => a.type === 'book-appointment');
                if (appointmentAction?.config?.appointmentSettingId) {
                    const setting = await getAppointmentSettingById(appointmentAction.config.appointmentSettingId);
                    setAppointmentSetting(setting || null);
                }
            }

            const appointment = await getAppointmentForCourse(user.uid, courseId);

            if (appointment && appointment.id) {
                const { firestore } = initializeFirebase();
                const appointmentRef = doc(firestore, 'appointments', appointment.id);
                unsubscribe = onSnapshot(appointmentRef, (docSnap) => {
                    if (docSnap.exists()) {
                         const data = docSnap.data();
                         setExistingAppointment({
                            id: docSnap.id,
                            ...data,
                            requestedSlot: (data.requestedSlot as any).toDate(),
                         } as Appointment);
                    } else {
                        setExistingAppointment(null);
                    }
                });
            } else {
                 setExistingAppointment(null);
            }
        } catch (error) {
            console.error(t('appointment_check_error'), error);
            toast({ variant: 'destructive', title: t('error'), description: t('appointment_load_error') });
        } finally {
            setIsLoading(false);
        }
    };

    setupListener();

    return () => unsubscribe();
  }, [user, courseId, router, toast, t]);

  useEffect(() => {
    const handlePassedCall = async () => {
        if (existingAppointment?.callStatus === 'passed' && user && courseId) {
            try {
                const result = await checkAndEnrollUserAfterSubmission(user.uid, courseId);
                if (result.status === 'enrolled') {
                    await fetchEnrolledCourses();
                    toast({ title: t('enrolled_success'), description: t('enrolled_success_desc') });
                    router.push(`/courses/${courseId}`);
                } else if (result.status === 'pending' && result.nextAction) {
                    const { type, config } = result.nextAction;
                    if (type === 'quiz' && config?.quizId) {
                        router.push(`/quiz/${config.quizId}?courseId=${courseId}`);
                    }
                }
            } catch (error) {
                console.error("Error checking next step after call:", error);
            }
        }
    };

    handlePassedCall();
  }, [existingAppointment?.callStatus, user, courseId, router, toast, fetchEnrolledCourses]);
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const now = new Date();

  const availableTimes = appointmentSetting?.availableTimes || ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];

  const handleBookAppointment = async () => {
    if (!user || !profile || !course || !selectedDate || !selectedTime) {
      toast({ variant: 'destructive', title: t('error'), description: t('appointment_select_time_error') });
      return;
    }
    setIsSubmitting(true);
    
    const [hours, minutes] = selectedTime.split(':').map(Number);
    const requestedSlot = new Date(selectedDate);
    requestedSlot.setHours(hours, minutes, 0, 0);

    const isOffline = appointmentSetting?.type === 'offline';

    try {
      await createAppointment({
        studentId: user.uid,
        studentName: profile.name,
        courseId: course.id,
        courseTitle: typeof course.title === 'string' ? course.title : course.title.vi,
        teacherId: course.createdBy,
        requestedSlot: requestedSlot,
        status: isOffline ? 'approved' : 'pending',
        isOffline,
        address: isOffline ? appointmentSetting?.address : undefined,
      });

      toast({
        title: isOffline ? 'Xác nhận thành công!' : t('appointment_request_sent_title'),
        description: isOffline ? 'Bạn đã xác nhận tham gia buổi hẹn offline.' : t('appointment_request_sent_desc'),
      });

      // For offline, directly check the next step as it's auto-approved
      if (isOffline) {
          const result = await checkAndEnrollUserAfterSubmission(user.uid, course.id);
           if (result.status === 'enrolled') {
                await fetchEnrolledCourses();
                toast({ title: t('enrolled_success'), description: t('enrolled_success_desc') });
                router.push(`/courses/${course.id}`);
            } else if (result.status === 'pending' && result.nextAction) {
                // Navigate to next step
                const { type, config } = result.nextAction;
                if (type === 'quiz' && config?.quizId) {
                    router.push(`/quiz/${config.quizId}?courseId=${course.id}`);
                }
            } else {
                 router.refresh();
            }
      } else {
        router.refresh();
      }

    } catch (error) {
      console.error(t('appointment_booking_error_log'), error);
      toast({ variant: 'destructive', title: t('error'), description: t('appointment_booking_error_toast') });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: Appointment['status']) => {
    switch (status) {
      case 'pending':
        return <Badge variant="secondary"><Clock className="mr-1 h-3 w-3" />{t('appointment_status_pending')}</Badge>;
      case 'approved':
        return <Badge><CheckCircle className="mr-1 h-3 w-3" />{t('appointment_status_approved')}</Badge>;
      case 'rejected':
        return <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" />{t('appointment_status_rejected')}</Badge>;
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
                <Button variant="ghost" asChild className="absolute top-4 left-4">
                    <Link href={`/courses/${courseId}`}>
                      <ArrowLeft className="mr-2 h-4 w-4" />
                      {t('back_to_course')}
                    </Link>
                </Button>
                <CardTitle className="text-center pt-12">{t('appointment_status_title')}</CardTitle>
                <CardDescription className="text-center">
                    {t('appointment_already_booked')}
                </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center space-y-4 text-center">
                 {getStatusBadge(existingAppointment.status)}
                <p>{t('course')}: <strong>{course ? (typeof course.title === 'string' ? course.title : course.title.vi) : ''}</strong></p>
                <p>{t('appointment_requested_time')}: <strong>{format(existingAppointment.requestedSlot, 'HH:mm, dd/MM/yyyy')}</strong></p>
                
                {existingAppointment.isOffline && existingAppointment.address && (
                    <div className="flex items-center gap-2 rounded-md bg-muted p-3 text-sm">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        <div>
                            <p className="font-semibold">Địa điểm:</p>
                            <p>{existingAppointment.address}</p>
                        </div>
                    </div>
                )}
                
                {existingAppointment.status === 'pending' && <p className="text-muted-foreground">{t('appointment_pending_desc')}</p>}
                {existingAppointment.status === 'approved' && !existingAppointment.isOffline && (
                    <div className="space-y-4">
                        <p className="text-green-600 font-semibold">{t('appointment_approved_desc')}</p>
                        {existingAppointment.callLink && (
                             <Button asChild>
                                <Link href={existingAppointment.callLink}>
                                    <Video className="mr-2 h-4 w-4" />
                                    {t('appointment_join_call')}
                                </Link>
                            </Button>
                        )}
                    </div>
                )}
                 {existingAppointment.status === 'approved' && existingAppointment.isOffline && (
                    <p className="text-green-600 font-semibold">Vui lòng đến đúng giờ và địa điểm đã hẹn.</p>
                 )}
            </CardContent>
        </Card>
    )
  }

  const isOffline = appointmentSetting?.type === 'offline';

  return (
    <Card>
      <CardHeader>
        <Button variant="ghost" asChild className="absolute top-4 left-4">
           <Link href={`/courses/${courseId}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('back_to_course')}
            </Link>
        </Button>
        <CardTitle className="text-center pt-12">{t('appointment_book_title')}</CardTitle>
        <CardDescription className="text-center">
          {existingAppointment?.status === 'rejected' && <span className="text-destructive font-semibold">{t('appointment_rejected_prompt')}</span>}
          <br/>
          {t('appointment_select_slot_for_course')} {course ? (typeof course.title === 'string' ? course.title : course.title.vi) : <Loader2 className="inline-block h-4 w-4 animate-spin"/>}
        </CardDescription>
      </CardHeader>
      <CardContent className={isOffline ? "" : "grid md:grid-cols-2 gap-8"}>
        {!isOffline ? (
            <>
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
                    <h4 className="font-semibold">{t('appointment_select_time')}: {selectedDate ? format(selectedDate, 'dd/MM/yyyy') : ''}</h4>
                    <div className="grid grid-cols-3 gap-2">
                        {availableTimes.map(time => {
                            const [hours, minutes] = time.split(':').map(Number);
                            const slotDateTime = new Date(selectedDate || now);
                            slotDateTime.setHours(hours, minutes, 0, 0);

                            const isPast = selectedDate && isSameDay(selectedDate, now) && isBefore(slotDateTime, now);

                            return (
                                <Button
                                    key={time}
                                    variant={selectedTime === time ? 'default' : 'outline'}
                                    onClick={() => setSelectedTime(time)}
                                    disabled={isPast}
                                >
                                    {time}
                                </Button>
                            )
                        })}
                    </div>
                </div>
            </>
        ) : (
             <div className="space-y-4 rounded-md border p-4">
                <h4 className="font-semibold">Thông tin buổi hẹn Offline</h4>
                <div className="flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-muted-foreground" />
                    <div>
                        <p className="font-medium">Địa điểm:</p>
                        <p>{appointmentSetting?.address}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-muted-foreground" />
                    <div>
                        <p className="font-medium">Các khung giờ có thể diễn ra:</p>
                        <div className="flex flex-wrap gap-2 mt-1">
                            {availableTimes.map(time => <Badge key={time} variant="secondary">{time}</Badge>)}
                        </div>
                    </div>
                </div>
                <p className="text-sm text-muted-foreground pt-2">Lưu ý: Bạn chỉ cần xác nhận tham gia. Thời gian và địa điểm cụ thể sẽ được giáo viên sắp xếp và thông báo sau.</p>
            </div>
        )}
      </CardContent>
      <CardContent className="flex flex-col gap-2">
         <Button 
            className="w-full" 
            disabled={isSubmitting || (isOffline && !appointmentSetting)}
            onClick={() => {
                if (isOffline) {
                    // For offline, we can just pick a default time to satisfy the logic.
                    // The actual time will be arranged separately.
                    setSelectedDate(new Date());
                    setSelectedTime(availableTimes[0]);
                    // Use a timeout to ensure state is set before submitting
                    setTimeout(() => handleBookAppointment(), 0);
                } else {
                    handleBookAppointment();
                }
            }}
        >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isOffline ? "Xác nhận tham gia" : t('appointment_confirm_booking')}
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
