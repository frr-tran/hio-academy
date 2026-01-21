'use client';

import { Suspense, use } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { getCourseById, Course } from '@/firebase/courses';
import { createAppointment, getAppointmentForCourse, Appointment } from '@/firebase/appointments';
import { Loader2, ArrowLeft, Clock, CheckCircle, XCircle, Video, MapPin, Calendar as CalendarIcon } from 'lucide-react';
import { addDays, format, isBefore, isSameDay, subHours, isAfter, addHours } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import React, { useState, useEffect, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { doc, onSnapshot } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { getCourseFlowById } from '@/firebase/course-flows';
import { getAppointmentSettingById, getAllAppointmentSettings, AppointmentSetting } from '@/firebase/appointment-settings';

function AppointmentBooking() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();

  const [course, setCourse] = useState<Course | null>(null);
  const [existingAppointment, setExistingAppointment] = useState<Appointment | null>(null);
  const [appointmentSetting, setAppointmentSetting] = useState<AppointmentSetting | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [triggerType, setTriggerType] = useState<string | null>(null);
  const [appointmentSettingId, setAppointmentSettingId] = useState<string | null>(null);
  
  useEffect(() => {
    setCourseId(searchParams.get('courseId'));
    setTriggerType(searchParams.get('triggerType'));
    setAppointmentSettingId(searchParams.get('appointmentSettingId'));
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

            let specificAppointmentSettingId = appointmentSettingId;

            if (specificAppointmentSettingId) {
                const setting = await getAppointmentSettingById(specificAppointmentSettingId);
                setAppointmentSetting(setting || null);
            } else {
                // Fallback: If no specific setting is found via flow, get all and pick the first one.
                const allSettings = await getAllAppointmentSettings();
                if (allSettings.length > 0) {
                    setAppointmentSetting(allSettings[0]);
                    specificAppointmentSettingId = allSettings[0].id; // Use this ID for querying existing appointments
                }
            }

            if (specificAppointmentSettingId) {
                 const appointment = await getAppointmentForCourse(user.uid, courseId, triggerType, specificAppointmentSettingId);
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
  }, [user, courseId, router, toast, t, triggerType, appointmentSettingId]);
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const now = new Date();

  const availableTimes = appointmentSetting?.availableTimes || ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];

  const handleBookAppointment = async () => {
    if (!user || !profile || !course || !appointmentSetting || (appointmentSetting?.type !== 'offline' && (!selectedDate || !selectedTime))) {
        toast({ variant: 'destructive', title: t('error'), description: t('appointment_select_time_error') });
        return;
    }
    setIsSubmitting(true);
    
    let requestedSlot;
    if (appointmentSetting?.type === 'offline') {
        // For offline, we can use a placeholder time as the exact time is arranged later.
        // It will be updated by the admin.
        requestedSlot = new Date(); 
    } else {
        const [hours, minutes] = selectedTime!.split(':').map(Number);
        requestedSlot = new Date(selectedDate!);
        requestedSlot.setHours(hours, minutes, 0, 0);
    }
    
    const isOffline = appointmentSetting?.type === 'offline';

    try {
      await createAppointment({
        studentId: user.uid,
        studentName: profile.name,
        courseId: course.id,
        courseTitle: typeof course.title === 'string' ? course.title : course.title.vi,
        teacherId: course.createdBy,
        requestedSlot: requestedSlot,
        status: 'pending', // ALWAYS pending now, for both online and offline
        isOffline,
        address: isOffline ? appointmentSetting?.address : undefined,
        triggerType: triggerType as 'before-enroll' | 'after-learning' | undefined,
        appointmentSettingId: appointmentSetting.id,
      });

      toast({
        title: t('appointment_request_sent_title'),
        description: t('appointment_request_sent_desc'),
      });
      
      router.refresh();
      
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

  const formatTime12h = (time24h?: string) => {
    if (!time24h) return '';
    const [hours, minutes] = time24h.split(':').map(Number);
    if (isNaN(hours) || isNaN(minutes)) return time24h;
    
    if (language === 'vi') {
        const period = hours < 12 ? 'Sáng' : 'Chiều';
        return `${time24h} ${period}`;
    }

    // English formatting
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const hour12 = hours % 12 || 12; // Convert 0 and 12 to 12
    return `${String(hour12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${ampm}`;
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
    const appointmentTime = existingAppointment.requestedSlot;
    const isJoinable = !existingAppointment.isOffline && isAfter(now, subHours(appointmentTime, 1)) && isBefore(now, addHours(appointmentTime, 1));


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
                
                 {existingAppointment.status === 'approved' && existingAppointment.isOffline && (
                    <div className="flex flex-col gap-2 rounded-md bg-muted p-3 text-sm text-left">
                        <div className="flex items-center gap-2">
                             <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                             <p>Thời gian: <strong>{format(existingAppointment.requestedSlot, 'HH:mm, dd/MM/yyyy')}</strong></p>
                        </div>
                        <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-muted-foreground" />
                            <p>Địa điểm: <strong>{existingAppointment.address}</strong></p>
                        </div>
                    </div>
                )}
                 {existingAppointment.status === 'approved' && !existingAppointment.isOffline && (
                    <p>{t('appointment_requested_time')}: <strong>{format(existingAppointment.requestedSlot, 'HH:mm, dd/MM/yyyy')}</strong></p>
                 )}
                
                {existingAppointment.status === 'pending' && <p className="text-muted-foreground">{t('appointment_pending_desc')}</p>}
                
                {existingAppointment.status === 'approved' && !existingAppointment.isOffline && (
                    <div className="space-y-4">
                        <p className="text-green-600 font-semibold">{t('appointment_approved_desc')}</p>
                        {existingAppointment.callLink && (
                             <Button asChild disabled={!isJoinable}>
                                <Link href={existingAppointment.callLink}>
                                    <Video className="mr-2 h-4 w-4" />
                                    {t('appointment_join_call')}
                                </Link>
                            </Button>
                        )}
                        {!isJoinable && (
                            <p className="text-xs text-muted-foreground">Nút tham gia sẽ được kích hoạt 1 giờ trước cuộc hẹn.</p>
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
  
  const getDisplayTitle = () => {
    if (!appointmentSetting?.name) return t('appointment_book_title');
    if (typeof appointmentSetting.name === 'string') return appointmentSetting.name;
    return appointmentSetting.name[language] || appointmentSetting.name.vi;
  }

  return (
    <Card>
      <CardHeader>
        <Button variant="ghost" asChild className="absolute top-4 left-4">
           <Link href={`/courses/${courseId}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('back_to_course')}
            </Link>
        </Button>
        <CardTitle className="text-center pt-12">{getDisplayTitle()}</CardTitle>
        <CardDescription className="text-center">
          {existingAppointment?.status === 'rejected' && <span className="text-destructive font-semibold">{t('appointment_rejected_prompt')}</span>}
          <br/>
          {isOffline ? 'Xác nhận tham gia buổi hẹn trực tiếp cho khóa học' : t('appointment_select_slot_for_course')} {course ? (typeof course.title === 'string' ? course.title : course.title.vi) : <Loader2 className="inline-block h-4 w-4 animate-spin"/>}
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
                        <p className="font-medium">Địa chỉ:</p>
                        <p>{appointmentSetting?.address}</p>
                    </div>
                </div>
                
                 <div className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-muted-foreground" />
                    <div>
                        {appointmentSetting?.startTime && appointmentSetting?.endTime ? (
                            <>
                                <p className="font-medium">Thời gian hoạt động đề xuất:</p>
                                <p><strong>{formatTime12h(appointmentSetting.startTime)} - {formatTime12h(appointmentSetting.endTime)}</strong></p>
                            </>
                        ) : (
                            <>
                                <p className="font-medium">Các khung giờ có thể diễn ra:</p>
                                <div className="flex flex-wrap gap-2 mt-1">
                                    {availableTimes.map(time => <Badge key={time} variant="secondary">{time}</Badge>)}
                                </div>
                            </>
                        )}
                    </div>
                </div>

                <p className="text-sm text-muted-foreground pt-2">Lưu ý: Bạn chỉ cần xác nhận tham gia. Thời gian và địa điểm cụ thể sẽ được giáo viên sắp xếp và thông báo sau.</p>
            </div>
        )}
      </CardContent>
      <CardContent className="flex flex-col gap-2">
         <Button 
            className="w-full" 
            disabled={isSubmitting || !appointmentSetting || (appointmentSetting.type === 'online' && !selectedTime)}
            onClick={handleBookAppointment}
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
