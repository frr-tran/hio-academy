'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, ArrowLeft, File as FileIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/hooks/use-translation';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

import { getAppointmentById, Appointment } from '@/firebase/appointments';
import { getSubmissionTemplateById, SubmissionTemplate, Submission, getSubmissions, createSubmission } from '@/firebase/submissions';
import { getAppointmentSettingById } from '@/firebase/appointment-settings';
import Link from 'next/link';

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
                if (!setting || !setting.requiresEvaluation || !setting.evaluationTemplateId) {
                     toast({ variant: 'destructive', title: t('error'), description: "This appointment does not require evaluation." });
                     router.push('/admin/appointments');
                     return;
                }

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
    
    const allFields = useMemo(() => {
        if (!template) return [];
        return [...(template.fields || []), ...(template.fieldGroups || []).flatMap(g => g.fields)];
    }, [template]);

    if (isLoading) {
        return <Card><CardHeader><Skeleton className="h-8 w-1/2" /></CardHeader><CardContent><Skeleton className="h-64 w-full" /></CardContent></Card>
    }

    if (!template || !appointment) {
        return <Card><CardContent className="text-center p-8">Không tìm thấy thông tin cần thiết để đánh giá.</CardContent></Card>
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
                         <Button asChild variant="outline" className="w-full mt-4">
                            <Link href="/admin/appointments"><ArrowLeft className="mr-2 h-4 w-4" /> Quay lại danh sách</Link>
                         </Button>
                    </div>
                ) : (
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
