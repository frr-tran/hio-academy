'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { getCourseById, Course } from '@/firebase/courses';
import { createAppointment, Appointment } from '@/firebase/appointments';
import { Loader2, ArrowLeft } from 'lucide-react';
import { addDays, format, isBefore } from 'date-fns';

export default function BookAppointmentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile } = useAuth();
  const { toast } = useToast();

  const courseId = searchParams.get('courseId');
  const [course, setCourse] = useState<Course | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!courseId) {
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Không tìm thấy thông tin khóa học.' });
      router.push('/courses');
      return;
    }
    getCourseById(courseId).then(setCourse);
  }, [courseId, router, toast]);
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const availableTimes = ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];

  const handleBookAppointment = async () => {
    if (!user || !profile || !course || !selectedDate || !selectedTime) {
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Vui lòng chọn ngày và giờ.' });
      return;
    }
    setIsLoading(true);
    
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
      router.push(`/courses`);
    } catch (error) {
      console.error("Lỗi đặt lịch hẹn:", error);
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể đặt lịch hẹn. Vui lòng thử lại.' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <Button variant="ghost" onClick={() => router.back()} className="absolute top-4 left-4">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Quay lại
        </Button>
        <CardTitle className="text-center pt-12">Đặt lịch hẹn tư vấn</CardTitle>
        <CardDescription className="text-center">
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
            disabled={!selectedDate || !selectedTime || isLoading}
            onClick={handleBookAppointment}
        >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Xác nhận đặt lịch
        </Button>
      </CardContent>
    </Card>
  );
}
