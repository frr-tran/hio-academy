
'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, ArrowLeft, File as FileIcon, Info } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/hooks/use-translation';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

import { getAppointmentById, Appointment } from '@/firebase/appointments';
import { getSubmissionTemplateById, SubmissionTemplate, Submission, getSubmissions, createSubmission, SubmissionTemplateField } from '@/firebase/submissions';
import { getAppointmentSettingById } from '@/firebase/appointment-settings';
import Link from 'next/link';
import { Separator } from '@/components/ui/separator';

// Reusable component to render a single form field
const RenderFormField = ({ field, control, getDisplayValue }: { field: SubmissionTemplateField, control: any, getDisplayValue: (f: any) => string }) => {
    // If a field has no evaluation part, it shouldn't be rendered on this form.
    if (!field.evaluation) {
        return null;
    }

    const evaluationType = field.evaluation.type;
    const evaluationOptions = field.evaluation.options || [];

    return (
        <FormField
            key={field.id}
            control={control}
            name={field.id}
            rules={{ required: field.required ? "This field is required" : false }}
            render={({ field: formField }) => (
                <FormItem className="space-y-2">
                    {/* The label is the question being evaluated */}
                    <FormLabel className={`font-medium ${field.required ? "after:content-['*'] after:ml-0.5 after:text-red-500" : ""}`}>{getDisplayValue(field.label)}</FormLabel>
                    
                    {/* The note for the original question */}
                    {field.note && getDisplayValue(field.note) && (
                        <FormDescription className="italic !mt-1">{getDisplayValue(field.note)}</FormDescription>
                    )}

                    {/* The criteria for evaluation */}
                    {field.evaluation?.criteria && getDisplayValue(field.evaluation.criteria) && (
                        <div className="!mt-2 p-3 bg-blue-50 border border-blue-200 rounded-md text-sm text-blue-900 flex items-start gap-2">
                            <Info className="h-4 w-4 mt-0.5 flex-shrink-0"/>
                            <div>
                                <span className="font-semibold">Tiêu chí đánh giá:</span>
                                <p className="whitespace-pre-wrap">{getDisplayValue(field.evaluation.criteria)}</p>
                            </div>
                        </div>
                    )}
                    
                    {/* The actual input for the teacher's evaluation */}
                    <FormControl>
                        {evaluationType === 'radio' ? (
                            <RadioGroup onValueChange={formField.onChange} defaultValue={formField.value} className="space-y-2 pt-1">
                                {evaluationOptions.map(option => (
                                    <FormItem key={option.id} className="flex items-center space-x-3 space-y-0">
                                        <FormControl>
                                            <RadioGroupItem value={getDisplayValue(option.text)} />
                                        </FormControl>
                                        <FormLabel className="font-normal">{getDisplayValue(option.text)}</FormLabel>
                                    </FormItem>
                                ))}
                            </RadioGroup>
                        ) : ( // Default to 'text'
                            <Textarea {...formField} placeholder="Nhập đánh giá của bạn..."/>
                        )}
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />
    );
};

const RenderSubmittedAnswer = ({ field, answer, getDisplayValue, t }: { field: SubmissionTemplateField, answer: string | undefined, getDisplayValue: (f: any) => string, t: (key: string) => string }) => {
    if (!answer) return null;
    const isUrl = typeof answer === 'string' && (answer.startsWith('http://') || answer.startsWith('https://'));
    return (
        <div key={field.id} className="text-sm">
            <p className="font-medium text-muted-foreground">{getDisplayValue(field.label) || field.id}</p>
            {isUrl ? (
                <a href={answer} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                    <FileIcon className="h-4 w-4" /> {t('view_file')}
                </a>
            ) : (
                <p className="p-2 bg-background rounded-md">{answer || 'N/A'}</p>
            )}
        </div>
    );
};


export default function EvaluateAppointmentPage() {
    const { t, language } = useTranslation();
    const { user: reviewer } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const params = useParams();
    const appointmentId = params.appointmentId as string;

    const [appointment, setAppointment] = useState<Appointment | null>(null);
    const [template, setTemplate] = useState<SubmissionTemplate | null>(null);
    const [existingSubmission, setExistingSubmission] = useState<Submission | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [settingId, setSettingId] = useState<string | null>(null);
    const [templateId, setTemplateId] = useState<string | null>(null);

    const form = useForm();

    const getDisplayValue = useCallback((field: any) => {
        if (typeof field === 'object' && field !== null) {
            return field[language] || field.vi;
        }
        return field;
    }, [language]);

    useEffect(() => {
        if (!appointmentId || !reviewer) return;

        async function fetchData() {
            setIsLoading(true);
            try {
                const currentAppointment = await getAppointmentById(appointmentId);
                if (!currentAppointment) {
                    toast({ variant: 'destructive', title: t('error'), description: "Appointment not found." });
                    router.push('/admin/appointments');
                    return;
                }
                setAppointment(currentAppointment);
                
                const setting = await getAppointmentSettingById(currentAppointment.appointmentSettingId!);
                setSettingId(setting?.id || null);

                if (!setting || !setting.requiresEvaluation || !setting.evaluationTemplateId) {
                     toast({ variant: 'destructive', title: t('error'), description: "This appointment does not require evaluation." });
                     router.push('/admin/appointments');
                     return;
                }
                setTemplateId(setting.evaluationTemplateId);

                const fetchedTemplate = await getSubmissionTemplateById(setting.evaluationTemplateId);
                setTemplate(fetchedTemplate || null);

                const allSubmissions = await getSubmissions('all'); 
                const existingSub = allSubmissions.find(sub => sub.appointmentId === appointmentId);
                setExistingSubmission(existingSub || null);
                if (existingSub) {
                    form.reset(existingSub.answers);
                }

            } catch (error) {
                console.error("Error fetching evaluation data:", error);
                toast({ variant: 'destructive', title: t('error'), description: "Could not load evaluation data." });
            } finally {
                setIsLoading(false);
            }
        }
        
        fetchData();
    }, [appointmentId, reviewer, form, toast, t, router]);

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
            router.push('/admin/appointments');
        } catch (error) {
            console.error("Error submitting evaluation:", error);
            toast({ variant: 'destructive', title: t('error'), description: "Không thể lưu đánh giá." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    if (isLoading) {
        return <Card><CardHeader><Skeleton className="h-8 w-1/2" /></CardHeader><CardContent><Skeleton className="h-64 w-full" /></CardContent></Card>
    }

    if (!template || !appointment) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle className="text-center text-destructive">Lỗi tải dữ liệu</CardTitle>
                </CardHeader>
                <CardContent className="text-center p-8 space-y-4">
                    <p>Không thể tải tất cả thông tin cần thiết để hiển thị trang đánh giá này.</p>
                    {!appointment && <p className="text-sm text-muted-foreground">Không tìm thấy lịch hẹn.</p>}
                    {appointment && !template && (
                        <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md text-left">
                            <p className="font-semibold text-foreground">Không tìm thấy mẫu đánh giá được liên kết.</p>
                            <p>ID Lịch hẹn: <code className="font-mono">{appointmentId}</code></p>
                            {settingId && <p>ID Cài đặt Lịch hẹn: <code className="font-mono">{settingId}</code></p>}
                            {templateId && <p>ID Mẫu cần tìm: <code className="font-mono">{templateId}</code></p>}
                            <p className="mt-2">Mẫu này có thể đã bị xóa hoặc chưa bao giờ tồn tại. Vui lòng kiểm tra lại cấu hình của "Cài đặt Lịch hẹn".</p>
                        </div>
                    )}
                     <Button onClick={() => router.push('/admin/appointments')}>
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Quay lại danh sách lịch hẹn
                    </Button>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="w-full max-w-4xl mx-auto">
            <CardHeader>
                <CardTitle>Đánh giá buổi hẹn</CardTitle>
                <CardDescription>
                    Đánh giá cho học viên {appointment.studentName} sau buổi hẹn khóa học "{appointment.courseTitle}".
                </CardDescription>
            </CardHeader>
            <CardContent>
                {existingSubmission ? (
                    <div className="space-y-6">
                        <h4 className="font-semibold text-lg">Nội dung đã nộp:</h4>
                         <div className="space-y-6 rounded-md border p-4">
                            {template.fields && template.fields.map(field => (
                                <RenderSubmittedAnswer key={field.id} field={field} answer={existingSubmission.answers[field.id]} getDisplayValue={getDisplayValue} t={t} />
                            ))}
                            {template.fieldGroups && template.fieldGroups.map(group => (
                                <div key={group.id} className="space-y-4">
                                    <h5 className="font-bold text-base border-b pb-2">{getDisplayValue(group.title)}</h5>
                                    <div className="pl-4 space-y-4">
                                        {group.fields.map(field => (
                                            <RenderSubmittedAnswer key={field.id} field={field} answer={existingSubmission.answers[field.id]} getDisplayValue={getDisplayValue} t={t} />
                                        ))}
                                        {group.summary && (
                                             <>
                                                <Separator />
                                                <h6 className="font-semibold text-md">Tổng kết mục</h6>
                                                <RenderSubmittedAnswer field={group.summary} answer={existingSubmission.answers[group.summary.id]} getDisplayValue={getDisplayValue} t={t} />
                                             </>
                                        )}
                                    </div>
                                </div>
                            ))}
                         </div>
                         <Button asChild variant="outline" className="w-full mt-4">
                            <Link href="/admin/appointments"><ArrowLeft className="mr-2 h-4 w-4" /> Quay lại danh sách</Link>
                         </Button>
                    </div>
                ) : (
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                            
                            {template.fields && template.fields.map(field => (
                                <RenderFormField key={field.id} field={field} control={form.control} getDisplayValue={getDisplayValue} />
                            ))}

                            {template.fieldGroups && template.fieldGroups.map(group => (
                                <Card key={group.id} className="p-4 bg-muted/50">
                                    <h3 className="font-semibold text-lg mb-4">{getDisplayValue(group.title)}</h3>
                                    <div className="space-y-6">
                                        {group.fields.map(field => (
                                            <RenderFormField key={field.id} field={field} control={form.control} getDisplayValue={getDisplayValue} />
                                        ))}
                                        {group.summary && (
                                            <>
                                                <Separator className="my-4"/>
                                                <h4 className="font-semibold text-md">Tổng kết mục</h4>
                                                <RenderFormField field={group.summary} control={form.control} getDisplayValue={getDisplayValue} />
                                            </>
                                        )}
                                    </div>
                                </Card>
                            ))}


                            <div className="flex gap-4 pt-4">
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                    Nộp đánh giá
                                </Button>
                                <Button type="button" variant="ghost" onClick={() => router.push('/admin/appointments')} disabled={isSubmitting}>Hủy</Button>
                            </div>
                        </form>
                    </Form>
                )}
            </CardContent>
        </Card>
    )
}

    