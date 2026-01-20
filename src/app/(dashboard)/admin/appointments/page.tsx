
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getAppointments, updateAppointment, Appointment } from '@/firebase/appointments';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, startOfDay, endOfDay } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, X, Loader2, Clock, CheckCircle, XCircle, Video, Phone, PhoneOff, MapPin, Search, Calendar as CalendarIcon, Edit, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { updateAppointmentCallStatus } from '@/firebase/appointments';
import { getAllAppointmentSettings, getAppointmentSettingById, AppointmentSetting } from '@/firebase/appointment-settings';
import { SubmissionTemplate, getSubmissionTemplateById, Submission, getSubmissions, createSubmission } from '@/firebase/submissions';
import { useForm } from 'react-hook-form';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { File as FileIcon } from 'lucide-react';


function EditOfflineAppointmentDialog({ appointment, onUpdate, children, triggerButton }: { appointment: Appointment, onUpdate: () => void, children: React.ReactNode, triggerButton?: React.ReactNode }) {
    const { t } = useTranslation();
    const [date, setDate] = useState<Date | undefined>(appointment.requestedSlot);
    const [time, setTime] = useState<string>(appointment.requestedSlot ? format(appointment.requestedSlot, 'HH:mm') : '09:00');
    const [address, setAddress] = useState<string>(appointment.address || '');
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();
    const [isOpen, setIsOpen] = useState(false);


    const handleSave = async () => {
        if (!date || !time) {
            toast({ variant: 'destructive', title: t('error'), description: 'Vui lòng chọn ngày và giờ.' });
            return;
        }

        const [hours, minutes] = time.split(':').map(Number);
        const newRequestedSlot = new Date(date);
        newRequestedSlot.setHours(hours, minutes);

        setIsLoading(true);
        try {
            await updateAppointment(appointment.id!, { 
                requestedSlot: newRequestedSlot, 
                address: address,
                status: 'approved'
            });
            toast({ title: t('success'), description: 'Đã cập nhật lịch hẹn thành công.' });
            onUpdate();
            setIsOpen(false);
        } catch (error) {
            console.error("Failed to update appointment time:", error);
            toast({ variant: 'destructive', title: t('error'), description: 'Không thể cập nhật lịch hẹn.' });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>{triggerButton || children}</DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Sửa lịch hẹn Offline</DialogTitle>
                    <DialogDescription>Đặt ngày, giờ và địa điểm cụ thể cho buổi hẹn này trước khi duyệt.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="address" className="text-right">Địa điểm</Label>
                        <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} className="col-span-3" />
                    </div>
                     <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="date" className="text-right">Ngày</Label>
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button
                                    variant={"outline"}
                                    className="col-span-3 justify-start text-left font-normal"
                                >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {date ? format(date, "PPP") : <span>Chọn một ngày</span>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                                <Calendar mode="single" selected={date} onSelect={setDate} initialFocus />
                            </PopoverContent>
                        </Popover>
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="time" className="text-right">Giờ</Label>
                        <Input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="col-span-3" />
                    </div>
                </div>
                 <Button onClick={handleSave} disabled={isLoading}>
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Lưu và Duyệt
                </Button>
            </DialogContent>
        </Dialog>
    );
}


function EvaluationDialog({ open, onOpenChange, appointment, onSubmitted }: { open: boolean; onOpenChange: (open: boolean) => void; appointment: Appointment | null; onSubmitted: () => void }) {
    const { t, language } = useTranslation();
    const { user: reviewer } = useAuth();
    const { toast } = useToast();
    const [setting, setSetting] = useState<AppointmentSetting | null>(null);
    const [template, setTemplate] = useState<SubmissionTemplate | null>(null);
    const [existingSubmission, setExistingSubmission] = useState<Submission | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const form = useForm();

    const getDisplayValue = useCallback((field: any) => {
        if (typeof field === 'object' && field !== null) {
            return field[language] || field.vi;
        }
        return field;
    }, [language]);
    
    useEffect(() => {
        if (!open || !appointment) {
            // Reset state when dialog is closed or no appointment is selected
            setSetting(null);
            setTemplate(null);
            setExistingSubmission(null);
            form.reset();
            return;
        }

        async function fetchData() {
            setIsLoading(true);
            try {
                const fetchedSetting = await getAppointmentSettingById(appointment!.appointmentSettingId!);
                setSetting(fetchedSetting || null);
                
                if (fetchedSetting?.requiresEvaluation && fetchedSetting.evaluationTemplateId) {
                    const fetchedTemplate = await getSubmissionTemplateById(fetchedSetting.evaluationTemplateId);
                    setTemplate(fetchedTemplate || null);

                    // Check for existing submission for this appointment
                    const allSubmissions = await getSubmissions('all'); // This could be optimized if needed
                    const submission = allSubmissions.find(sub => sub.appointmentId === appointment.id);
                    setExistingSubmission(submission || null);
                    if (submission) {
                        form.reset(submission.answers);
                    }
                }
            } catch (error) {
                console.error("Error fetching evaluation data:", error);
                toast({ variant: 'destructive', title: t('error'), description: "Could not load evaluation data." });
            } finally {
                setIsLoading(false);
            }
        }
        
        fetchData();
    }, [open, appointment, form, toast, t]);

    const onSubmit = async (data: any) => {
        if (!reviewer || !template || !appointment) return;
        setIsSubmitting(true);
        try {
            await createSubmission({
                userId: appointment.studentId, // The submission is FOR the student
                courseId: appointment.courseId,
                templateId: template.id,
                appointmentId: appointment.id,
                answers: data,
                reviewerId: reviewer.uid, // The person filling the form is the reviewer
            });
            toast({ title: "Thành công!", description: "Đánh giá đã được lưu." });
            onSubmitted();
            onOpenChange(false);
        } catch (error) {
            console.error("Error submitting evaluation:", error);
            toast({ variant: 'destructive', title: t('error'), description: "Không thể lưu đánh giá." });
        } finally {
            setIsSubmitting(false);
        }
    };

    const allFields = useMemo(() => {
        if (!template) return [];
        return [...(template.fields || []), ...(template.fieldGroups || []).flatMap(g => g.fields)];
    }, [template]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Đánh giá buổi hẹn</DialogTitle>
                    <DialogDescription>
                        Đánh giá cho học viên {appointment?.studentName} sau buổi hẹn khóa học "{appointment?.courseTitle}".
                    </DialogDescription>
                </DialogHeader>
                {isLoading ? (
                    <div className="flex items-center justify-center h-48"><Loader2 className="h-8 w-8 animate-spin" /></div>
                ) : !template ? (
                    <p className="text-muted-foreground text-center py-8">Không tìm thấy mẫu đánh giá cho loại lịch hẹn này.</p>
                ) : existingSubmission ? (
                    <div className="space-y-4 max-h-[60vh] overflow-y-auto">
                        <h4 className="font-semibold">Nội dung đã nộp:</h4>
                         <div className="space-y-4 rounded-md border p-4">
                            {Object.entries(existingSubmission.answers).map(([fieldId, answer]) => {
                                const fieldDef = allFields.find(f => f.id === fieldId);
                                const isUrl = typeof answer === 'string' && (answer.startsWith('http://') || answer.startsWith('https://'));
                                return (
                                    <div key={fieldId} className="text-sm">
                                        <p className="font-medium text-muted-foreground">{getDisplayValue(fieldDef?.label) || fieldId}</p>
                                        {isUrl ? (
                                            <a href={answer} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                                                <FileIcon className="h-4 w-4" /> {t('view_file')}
                                            </a>
                                        ) : (
                                            <p className="p-2 bg-background rounded-md">{answer || 'N/A'}</p>
                                        )}
                                    </div>
                                )
                            })}
                         </div>
                    </div>
                ) : (
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
                            {allFields.map(field => (
                                 <FormField
                                    key={field.id}
                                    control={form.control}
                                    name={field.id}
                                    rules={{ required: field.required ? "This field is required" : false }}
                                    render={({ field: formField }) => (
                                        <FormItem>
                                            <FormLabel className={field.required ? "after:content-['*'] after:ml-0.5 after:text-red-500" : ""}>{getDisplayValue(field.label)}</FormLabel>
                                            <FormControl>
                                                {field.type === 'textarea' ? (
                                                    <Textarea {...formField} />
                                                ) : field.type === 'radio' ? (
                                                    <RadioGroup onValueChange={formField.onChange} defaultValue={formField.value} className="space-y-2">
                                                        {(field.options || []).map(option => (
                                                            <FormItem key={option.id} className="flex items-center space-x-3 space-y-0">
                                                                <FormControl>
                                                                    <RadioGroupItem value={getDisplayValue(option.text)} />
                                                                </FormControl>
                                                                <FormLabel className="font-normal">{getDisplayValue(option.text)}</FormLabel>
                                                            </FormItem>
                                                        ))}
                                                    </RadioGroup>
                                                ) : (
                                                    <Input type={field.type} {...formField} />
                                                )}
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            ))}
                            <DialogFooter className="pt-4 sticky bottom-0 bg-background">
                                <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Hủy</Button>
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                    Nộp đánh giá
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                )}
            </DialogContent>
        </Dialog>
    );
}

export default function AppointmentsPage() {
  const { t, language } = useTranslation();
  const { user, role } = useAuth();
  const { toast } = useToast();
  const locale = language === 'vi' ? vi : enUS;

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  // Filter states
  const [courseFilter, setCourseFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [callStatusFilter, setCallStatusFilter] = useState('all');
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);

  // States for evaluation dialog
  const [allSettings, setAllSettings] = useState<AppointmentSetting[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [isEvalDialogOpen, setEvalDialogOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const fetchData = useCallback(async () => {
    if (!user || (role !== 'admin' && role !== 'teacher')) return;
    setLoading(true);
    try {
        const [fetchedAppointments, fetchedSettings, fetchedSubmissions] = await Promise.all([
            getAppointments(),
            getAllAppointmentSettings(),
            getSubmissions('all')
        ]);
        setAppointments(fetchedAppointments);
        setAllSettings(fetchedSettings);
        setAllSubmissions(fetchedSubmissions);
    } catch (error) {
      console.error("Failed to fetch appointments:", error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: t('appointment_load_list_error')
      });
    } finally {
      setLoading(false);
    }
  }, [user, role, toast, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const uniqueCourses = useMemo(() => {
    const courseTitles = new Set(appointments.map(a => a.courseTitle));
    return Array.from(courseTitles);
  }, [appointments]);

  const { settingsMap, submissionsByAppointmentId } = useMemo(() => {
    const settingsMap = new Map(allSettings.map(s => [s.id, s]));
    const submissionsMap = new Map<string, Submission>();
    allSubmissions.forEach(sub => {
        if (sub.appointmentId) {
            submissionsMap.set(sub.appointmentId, sub);
        }
    });
    return { settingsMap, submissionsByAppointmentId: submissionsMap };
  }, [allSettings, allSubmissions]);


  const filteredAppointments = useMemo(() => {
    return appointments.filter(appointment => {
        const courseMatch = courseFilter === 'all' || appointment.courseTitle === courseFilter;
        const typeMatch = typeFilter === 'all' || (typeFilter === 'online' && !appointment.isOffline) || (typeFilter === 'offline' && appointment.isOffline);
        const statusMatch = statusFilter === 'all' || appointment.status === statusFilter;
        const callStatusMatch = callStatusFilter === 'all' || (callStatusFilter === 'not-called' && !appointment.callStatus) || appointment.callStatus === callStatusFilter;
        
        let dateMatch = true;
        if (startDate && appointment.requestedSlot) {
            dateMatch = appointment.requestedSlot >= startOfDay(startDate);
        }
        if (endDate && appointment.requestedSlot) {
            dateMatch = dateMatch && appointment.requestedSlot <= endOfDay(endDate);
        }

        return courseMatch && typeMatch && statusMatch && callStatusMatch && dateMatch;
    });
  }, [appointments, courseFilter, typeFilter, statusFilter, callStatusFilter, startDate, endDate]);

  const paginatedAppointments = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = startIndex + rowsPerPage;
    return filteredAppointments.slice(startIndex, endIndex);
  }, [filteredAppointments, currentPage, rowsPerPage]);

  const totalPages = Math.ceil(filteredAppointments.length / rowsPerPage);

  const handleUpdateStatus = async (appointmentId: string, status: 'approved' | 'rejected') => {
    setIsUpdating(appointmentId);
    try {
      await updateAppointment(appointmentId, { status });
      toast({
        title: t('success'),
        description: t('appointment_status_update_success', { status: t(status) }),
      });
      fetchData(); // Refresh the list
    } catch (error) {
      console.error(`Failed to ${status} appointment:`, error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: t('appointment_status_update_error')
      });
    } finally {
      setIsUpdating(null);
    }
  };
  
  const handleCallStatusUpdate = async (appointment: Appointment, callStatus: 'passed' | 'failed') => {
    if (!appointment.id || !user) return;
    setIsUpdating(appointment.id);
    try {
      await updateAppointmentCallStatus({ 
          appointmentId: appointment.id,
          callStatus: callStatus,
          courseId: appointment.courseId,
          studentId: appointment.studentId
      });
      toast({
        title: t('success'),
        description: t('call_status_update_success'),
      });
      fetchData();
    } catch (error) {
       console.error(`Failed to update call status:`, error);
       toast({
        variant: 'destructive',
        title: t('error'),
        description: t('call_status_update_error')
      });
    } finally {
        setIsUpdating(null);
    }
  }

  const getStatusBadge = (status: Appointment['status']) => {
    switch (status) {
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-200"><Clock className="mr-1 h-3 w-3" />{t('status_pending')}</Badge>;
      case 'approved':
        return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-200"><CheckCircle className="mr-1 h-3 w-3" />{t('status_approved')}</Badge>;
      case 'rejected':
        return <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" />{t('status_rejected')}</Badge>;
    }
  };

  const getCallStatusBadge = (status: Appointment['callStatus']) => {
    switch(status) {
        case 'passed':
            return <Badge className="bg-green-100 text-green-800 hover:bg-green-200"><CheckCircle className="mr-1 h-3 w-3" />{t('call_status_passed')}</Badge>;
        case 'failed':
            return <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" />{t('call_status_failed')}</Badge>;
        default:
            return <Badge variant="outline">{t('call_status_not_called')}</Badge>
    }
  }

  return (
    <>
    <Card>
      <CardHeader>
        <CardTitle>{t('appointment_manage_title')}</CardTitle>
        <CardDescription>{t('appointment_manage_desc')}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-4 mb-6">
            <Select value={courseFilter} onValueChange={setCourseFilter}>
                <SelectTrigger className="w-full sm:w-[200px]">
                    <SelectValue placeholder="Lọc theo khóa học" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Tất cả khóa học</SelectItem>
                    {uniqueCourses.map(title => (
                        <SelectItem key={title} value={title}>{title}</SelectItem>
                    ))}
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

            <div className="flex flex-wrap gap-4">
                 <Select value={typeFilter} onValueChange={setTypeFilter}>
                      <SelectTrigger className="w-[160px]">
                          <SelectValue placeholder="Lọc theo loại" />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="all">Tất cả các loại</SelectItem>
                          <SelectItem value="online">Online</SelectItem>
                          <SelectItem value="offline">Offline</SelectItem>
                      </SelectContent>
                  </Select>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-[160px]">
                          <SelectValue placeholder={t('filter_by_status')} />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="all">{t('all_statuses')}</SelectItem>
                          <SelectItem value="pending">{t('status_pending')}</SelectItem>
                          <SelectItem value="approved">{t('status_approved')}</SelectItem>
                          <SelectItem value="rejected">{t('status_rejected')}</SelectItem>
                      </SelectContent>
                  </Select>
                 <Select value={callStatusFilter} onValueChange={setCallStatusFilter}>
                      <SelectTrigger className="w-[180px]">
                          <SelectValue placeholder="Lọc theo trạng thái cuộc gọi" />
                      </SelectTrigger>
                      <SelectContent>
                          <SelectItem value="all">Tất cả trạng thái cuộc gọi</SelectItem>
                          <SelectItem value="not-called">{t('call_status_not_called')}</SelectItem>
                          <SelectItem value="passed">{t('call_status_passed')}</SelectItem>
                          <SelectItem value="failed">{t('call_status_failed')}</SelectItem>
                      </SelectContent>
                  </Select>
            </div>
        </div>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('student_header')}</TableHead>
                <TableHead>{t('course_header')}</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead>{t('requested_time_header')}</TableHead>
                <TableHead>{t('status_header')}</TableHead>
                <TableHead>{t('call_status_header')}</TableHead>
                <TableHead>Đánh giá</TableHead>
                <TableHead className="text-right">{t('actions_header')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-10 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-8 w-24" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-24 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : paginatedAppointments.length > 0 ? (
                paginatedAppointments.map(appointment => (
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
                     <TableCell>
                        <Badge variant={appointment.isOffline ? 'secondary' : 'default'} className="capitalize">
                            {appointment.isOffline ? <MapPin className="mr-1 h-3 w-3" /> : <Video className="mr-1 h-3 w-3" />}
                            {appointment.isOffline ? 'Offline' : 'Online'}
                        </Badge>
                     </TableCell>
                    <TableCell>{appointment.requestedSlot ? format(appointment.requestedSlot, 'HH:mm, dd/MM/yyyy', { locale }) : 'Chưa xếp lịch'}</TableCell>
                    <TableCell>{getStatusBadge(appointment.status)}</TableCell>
                    <TableCell>{getCallStatusBadge(appointment.callStatus)}</TableCell>
                    <TableCell>
                        {(() => {
                            const setting = settingsMap.get(appointment.appointmentSettingId || '');
                            if (appointment.status !== 'approved' || !setting?.requiresEvaluation) return null;
                            const existingEval = submissionsByAppointmentId.get(appointment.id!);

                            return (
                                <Button
                                    variant={existingEval ? "outline" : "default"}
                                    size="sm"
                                    onClick={() => {
                                        setSelectedAppointment(appointment);
                                        setEvalDialogOpen(true);
                                    }}
                                >
                                    <MessageSquare className="mr-2 h-4 w-4" />
                                    {existingEval ? "Xem Đánh giá" : "Đánh giá"}
                                </Button>
                            );
                        })()}
                    </TableCell>
                    <TableCell className="text-right">
                      {appointment.status === 'pending' ? (
                        <div className="flex gap-2 justify-end">
                            {appointment.isOffline ? (
                                <EditOfflineAppointmentDialog appointment={appointment} onUpdate={fetchData}>
                                    <Button variant="secondary" size="sm" className="bg-green-600 hover:bg-green-700 text-white" disabled={!!isUpdating}>
                                        {isUpdating === appointment.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4" />} {t('approve')}
                                    </Button>
                                </EditOfflineAppointmentDialog>
                            ) : (
                                <Button variant="secondary" size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => handleUpdateStatus(appointment.id!, 'approved')} disabled={!!isUpdating}>
                                    {isUpdating === appointment.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4" />} {t('approve')}
                                </Button>
                            )}
                          <Button variant="destructive" size="sm" onClick={() => handleUpdateStatus(appointment.id!, 'rejected')} disabled={!!isUpdating}>
                            <X className="mr-2 h-4 w-4" /> {t('reject')}
                          </Button>
                        </div>
                      ) : appointment.status === 'approved' && appointment.callStatus !== 'passed' ? (
                         <div className="flex gap-2 justify-end">
                            {appointment.isOffline ? (
                                <>
                                 {appointment.callStatus ? (
                                      <span className="text-xs text-muted-foreground">{t('processed')}</span>
                                 ) : (
                                    <>
                                        <EditOfflineAppointmentDialog appointment={appointment} onUpdate={fetchData}>
                                            <Button variant="outline" size="sm"><Edit className="mr-2 h-4 w-4" />Sửa</Button>
                                        </EditOfflineAppointmentDialog>
                                        <Button variant="outline" size="sm" onClick={() => handleCallStatusUpdate(appointment, 'passed')} disabled={isUpdating === appointment.id}>
                                            {isUpdating === appointment.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />} {t('call_status_passed')}
                                        </Button>
                                        <Button variant="destructive" size="sm" onClick={() => handleCallStatusUpdate(appointment, 'failed')} disabled={isUpdating === appointment.id}>
                                            <XCircle className="mr-2 h-4 w-4" /> {t('call_status_failed')}
                                        </Button>
                                    </>
                                 )}
                                </>
                            ) : (
                                <>
                                 {!appointment.callStatus && (
                                        <Button asChild variant="outline" size="sm" disabled={!appointment.callLink}>
                                            <Link href={appointment.callLink || '#'}>
                                                <Video className="mr-2 h-4 w-4" /> {t('start_call')}
                                            </Link>
                                        </Button>
                                    )}
                                    <Select
                                        value={appointment.callStatus || 'not-called'}
                                        onValueChange={(value) => handleCallStatusUpdate(appointment, value as 'passed' | 'failed')}
                                        disabled={isUpdating === appointment.id}
                                    >
                                        <SelectTrigger className="w-[180px]">
                                            <SelectValue placeholder={t('update_call_status')} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="not-called">{t('call_status_not_called')}</SelectItem>
                                            <SelectItem value="passed">{t('call_status_passed')}</SelectItem>
                                            <SelectItem value="failed">{t('call_status_failed')}</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </>
                            )}
                         </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">{t('processed')}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center">
                    {t('no_appointments_yet')}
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
                Hiển thị từ {filteredAppointments.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} đến {Math.min(currentPage * rowsPerPage, filteredAppointments.length)} trên {filteredAppointments.length} kết quả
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
     <EvaluationDialog 
        open={isEvalDialogOpen} 
        onOpenChange={setEvalDialogOpen}
        appointment={selectedAppointment}
        onSubmitted={fetchData}
     />
    </>
  );
}

