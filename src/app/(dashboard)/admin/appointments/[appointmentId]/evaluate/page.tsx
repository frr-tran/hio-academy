'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, ArrowLeft, File as FileIcon, Edit } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/hooks/use-translation';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

import { getAppointmentById, Appointment } from '@/firebase/appointments';
import { getSubmissionTemplateById, SubmissionTemplate, Submission, getSubmissions, createSubmission, SubmissionTemplateField } from '@/firebase/submissions';
import { getAppointmentSettingById, AppointmentSetting } from '@/firebase/appointment-settings';
import Link from 'next/link';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


const EvaluationSummary = ({ template, values, getDisplayValue }: { template: SubmissionTemplate, values: Record<string, any>, getDisplayValue: (f: any) => string }) => {
    if (!values) return null;

    const allFields = [
        ...(template.fields || []),
        ...(template.fieldGroups || []).flatMap(g => [
            ...g.fields,
            ...(g.summary ? [{...g.summary, isSummary: true}] : [])
        ])
    ];

    const evaluationEntries = allFields
        .filter(field => field.evaluation && values[`${field.id}_evaluation`])
        .map(field => {
            const group = template.fieldGroups?.find(g => g.fields.some(f => f.id === field.id) || g.summary?.id === field.id);
            return {
                groupTitle: group ? getDisplayValue(group.title) : null,
                label: getDisplayValue(field.label),
                value: values[`${field.id}_evaluation`],
                isSummary: !!(field as any).isSummary,
            }
        });

    if (evaluationEntries.length === 0) {
        return null;
    }

    // Group by groupTitle
    const groupedEntries = evaluationEntries.reduce((acc, entry) => {
        const key = entry.groupTitle || 'general';
        if (!acc[key]) {
            acc[key] = [];
        }
        acc[key].push(entry);
        return acc;
    }, {} as Record<string, typeof evaluationEntries>);

    return (
        <Card className="mb-6 bg-blue-50 dark:bg-blue-900/20 border-blue-200">
            <CardHeader>
                <CardTitle className="text-blue-900 dark:text-blue-200">Bản tóm tắt đánh giá</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {Object.keys(groupedEntries).map(groupTitle => (
                        <div key={groupTitle}>
                            {groupTitle !== 'general' && (
                                <h4 className="font-semibold text-base mb-2 border-b pb-1">{groupTitle}</h4>
                            )}
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-3/4">Mục</TableHead>
                                        <TableHead>Đánh giá</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {groupedEntries[groupTitle].map((entry, index) => (
                                        <TableRow key={index} className={entry.isSummary ? 'bg-muted/50' : ''}>
                                            <TableCell className={cn("font-medium", entry.isSummary && "pl-4 font-bold")}>{entry.label}</TableCell>
                                            <TableCell>{entry.value}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}

const RenderFormField = ({ field, control, getDisplayValue }: { field: SubmissionTemplateField, control: any, getDisplayValue: (f: any) => string }) => {
    const hasEvaluation = field.evaluation && field.evaluation.type && (field.evaluation.criteria?.vi || field.evaluation.criteria?.en || field.evaluation.options?.length);

    if (hasEvaluation) {
        const notesInput = (
            <FormField
                control={control}
                name={field.id}
                render={({ field: formField }) => (
                    <FormItem>
                        <FormLabel className="font-semibold text-base">{getDisplayValue(field.label)}</FormLabel>
                        {field.note && getDisplayValue(field.note) && <FormDescription className="italic !mt-1">{getDisplayValue(field.note)}</FormDescription>}
                        <FormControl>
                             {(() => {
                                switch(field.type) {
                                    case 'textarea':
                                        return <Textarea {...formField} placeholder="Ghi chú câu trả lời của ứng viên..." className="bg-muted/50"/>;
                                    case 'radio':
                                        return (
                                            <RadioGroup onValueChange={formField.onChange} defaultValue={formField.value} className="space-y-2 pt-1">
                                                {(field.options || []).map(option => (
                                                    <FormItem key={option.id} className="flex items-center space-x-3">
                                                        <FormControl><RadioGroupItem value={getDisplayValue(option.text)} /></FormControl>
                                                        <FormLabel className="font-normal">{getDisplayValue(option.text)}</FormLabel>
                                                    </FormItem>
                                                ))}
                                            </RadioGroup>
                                        );
                                    case 'file':
                                        return <Input type="text" {...formField} placeholder="Ghi chú về file đã nộp (VD: URL)..." className="bg-muted/50"/>;
                                    case 'date':
                                         return <Input type="date" {...formField} />;
                                    case 'tel':
                                    case 'email':
                                    case 'text':
                                    default:
                                        return <Input type={field.type} {...formField} placeholder="Ghi chú câu trả lời của ứng viên..." className="bg-muted/50"/>;
                                }
                            })()}
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        );

        const evaluationInput = (
            <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 rounded-md space-y-3">
                <h4 className="font-semibold text-blue-900 dark:text-blue-200">Đánh giá của Giáo viên</h4>
                {field.evaluation!.criteria && getDisplayValue(field.evaluation!.criteria) && (
                    <div className="text-sm text-blue-800 dark:text-blue-300 prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: getDisplayValue(field.evaluation!.criteria).replace(/\n/g, '<br/>') }} />
                )}
                <FormField
                    control={control}
                    name={`${field.id}_evaluation`}
                    render={({ field: formField }) => (
                        <FormItem>
                            <FormControl>
                                {field.evaluation!.type === 'radio' && field.evaluation!.options ? (
                                    <RadioGroup onValueChange={formField.onChange} defaultValue={formField.value} className="space-y-2 pt-1">
                                        {field.evaluation!.options.map(option => (
                                            <FormItem key={option.id} className="flex items-center space-x-3">
                                                <FormControl><RadioGroupItem value={getDisplayValue(option.text)} /></FormControl>
                                                <FormLabel className="font-normal">{getDisplayValue(option.text)}</FormLabel>
                                            </FormItem>
                                        ))}
                                    </RadioGroup>
                                ) : (
                                    <Textarea {...formField} placeholder="Nhập đánh giá chi tiết..." />
                                )}
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>
        );

        return (
            <div className="p-4 border rounded-lg bg-background">
                {notesInput}
                {evaluationInput}
            </div>
        );
    } else {
        return (
             <div className="p-4 border rounded-lg bg-background">
                <FormField
                    control={control}
                    name={field.id}
                    render={({ field: formField }) => (
                        <FormItem>
                            <FormLabel className="font-semibold text-base">{getDisplayValue(field.label)}</FormLabel>
                            {field.note && getDisplayValue(field.note) && <FormDescription className="italic !mt-1">{getDisplayValue(field.note)}</FormDescription>}
                            <FormControl>
                                {(() => {
                                    switch(field.type) {
                                        case 'textarea':
                                            return <Textarea {...formField} placeholder="Nhập câu trả lời..."/>;
                                        case 'radio':
                                            return (
                                                <RadioGroup onValueChange={formField.onChange} defaultValue={formField.value} className="space-y-2 pt-1">
                                                    {(field.options || []).map(option => (
                                                        <FormItem key={option.id} className="flex items-center space-x-3">
                                                            <FormControl><RadioGroupItem value={getDisplayValue(option.text)} /></FormControl>
                                                            <FormLabel className="font-normal">{getDisplayValue(option.text)}</FormLabel>
                                                        </FormItem>
                                                    ))}
                                                </RadioGroup>
                                            );
                                        case 'file':
                                            return <Input type="text" {...formField} placeholder="Nhập URL của file hoặc ghi chú..."/>;
                                        case 'date':
                                            return <Input type="date" {...formField} />;
                                        case 'tel':
                                        case 'email':
                                        case 'text':
                                        default:
                                            return <Input type={field.type} {...formField} placeholder="Nhập câu trả lời..."/>;
                                    }
                                })()}
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>
        );
    }
};


const RenderSubmittedAnswer = ({ field, answers, getDisplayValue }: { field: SubmissionTemplateField, answers: Record<string, string>, getDisplayValue: (f: any) => string }) => {
    const primaryAnswer = answers[field.id];
    const evaluationAnswer = answers[`${field.id}_evaluation`];

    const hasEvaluation = field.evaluation && field.evaluation.type && (field.evaluation.criteria?.vi || field.evaluation.criteria?.en || field.evaluation.options?.length);

    // Only render if there's some data to show
    if (!primaryAnswer && !evaluationAnswer) return null;

    return (
        <div className="text-sm space-y-3 p-4 border rounded-md">
            <p className="font-semibold text-foreground">{getDisplayValue(field.label) || field.id}</p>
            {hasEvaluation ? (
                <>
                    {primaryAnswer && (
                         <div>
                            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Ghi chú câu trả lời:</p>
                            <p className="mt-1 p-2 bg-gray-100 dark:bg-gray-800 rounded-md whitespace-pre-wrap">{primaryAnswer}</p>
                         </div>
                    )}
                     {evaluationAnswer && (
                         <div>
                            <p className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Đánh giá của giáo viên:</p>
                            <p className="mt-1 p-2 bg-blue-50 dark:bg-blue-900/30 rounded-md text-blue-900 dark:text-blue-200">{evaluationAnswer}</p>
                         </div>
                    )}
                </>
            ) : (
                 <>
                    {primaryAnswer && (
                        <div>
                            <p className="mt-1 p-2 bg-gray-100 dark:bg-gray-800 rounded-md whitespace-pre-wrap">{primaryAnswer}</p>
                        </div>
                    )}
                </>
            )}
        </div>
    )
};


export default function EvaluateAppointmentPage() {
    const { t, language } = useTranslation();
    const { user: reviewer } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const params = useParams();
    const appointmentId = params.appointmentId as string;

    const [appointment, setAppointment] = useState<Appointment | null>(null);
    const [appointmentSetting, setAppointmentSetting] = useState<AppointmentSetting | null>(null);
    const [evaluationTemplates, setEvaluationTemplates] = useState<SubmissionTemplate[]>([]);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
    const [template, setTemplate] = useState<SubmissionTemplate | null>(null);
    const [existingSubmission, setExistingSubmission] = useState<Submission | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    
    const form = useForm();
    const watchedValues = form.watch();

    const getDisplayValue = useCallback((field: any) => {
        if (typeof field === 'object' && field !== null) {
            return field[language] || field.vi;
        }
        return field;
    }, [language]);
    
    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const currentAppointment = await getAppointmentById(appointmentId);
            if (!currentAppointment) {
                toast({ variant: 'destructive', title: t('error'), description: "Appointment not found." });
                router.push('/admin/appointments');
                return;
            }
            setAppointment(currentAppointment);
            
            if (!currentAppointment.appointmentSettingId) {
                 toast({ variant: 'destructive', title: t('error'), description: "This appointment is not linked to any setting." });
                 router.push('/admin/appointments');
                 return;
            }

            const setting = await getAppointmentSettingById(currentAppointment.appointmentSettingId);
            setAppointmentSetting(setting || null);

            if (!setting || !setting.requiresEvaluation || !setting.evaluationTemplateIds || setting.evaluationTemplateIds.length === 0) {
                 toast({ variant: 'destructive', title: t('error'), description: "This appointment does not require evaluation." });
                 router.push('/admin/appointments');
                 return;
            }
            
            const templatePromises = setting.evaluationTemplateIds.map(id => getSubmissionTemplateById(id));
            const templates = (await Promise.all(templatePromises)).filter(Boolean) as SubmissionTemplate[];
            setEvaluationTemplates(templates);

            const allSubmissions = await getSubmissions('all'); 
            const existingSub = allSubmissions.find(sub => sub.appointmentId === appointmentId);
            setExistingSubmission(existingSub || null);
            
            const initialTemplateId = existingSub?.templateId || setting.defaultEvaluationTemplateId || templates[0]?.id;
            setSelectedTemplateId(initialTemplateId || null);

            if (existingSub) {
                form.reset(existingSub.answers);
                setIsEditing(false); // Start in view mode
            } else {
                setIsEditing(true); // Start in create mode
            }

        } catch (error) {
            console.error("Error fetching evaluation data:", error);
            toast({ variant: 'destructive', title: t('error'), description: "Could not load evaluation data." });
        } finally {
            setIsLoading(false);
        }
    }, [appointmentId, router, t, toast, form]);


    useEffect(() => {
        if (!appointmentId || !reviewer) return;
        fetchData();
    }, [appointmentId, reviewer, fetchData]);

    // Effect to update the active template when selection changes
    useEffect(() => {
        if (selectedTemplateId) {
            const activeTemplate = evaluationTemplates.find(t => t.id === selectedTemplateId);
            setTemplate(activeTemplate || null);
            // Optionally reset form if needed, though might not be desirable if just switching
            // form.reset({}); 
        }
    }, [selectedTemplateId, evaluationTemplates]);


    const onSubmit = async (data: any) => {
        if (!reviewer || !template || !appointment) return;
        setIsSubmitting(true);
        try {
            await createSubmission({
                userId: appointment.studentId,
                courseId: appointment.courseId,
                templateId: template.id,
                appointmentId: appointment.id,
                answers: data,
                reviewerId: reviewer.uid,
            });
            toast({ title: "Thành công!", description: "Đánh giá đã được lưu." });
            setIsEditing(false); // Switch back to view mode
            fetchData(); // Refetch to show the latest submission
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
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle>Đánh giá buổi hẹn</CardTitle>
                        <CardDescription>
                            Đánh giá cho học viên {appointment.studentName} sau buổi hẹn khóa học "{getDisplayValue(appointment.courseTitle)}".
                        </CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                {existingSubmission && !isEditing ? (
                    <div className="space-y-6">
                        <EvaluationSummary template={template} values={existingSubmission.answers} getDisplayValue={getDisplayValue} />
                        <div className="flex justify-between items-center">
                            <h4 className="font-semibold text-lg">Chi tiết đã nộp:</h4>
                            <Button onClick={() => setIsEditing(true)}>
                                <Edit className="mr-2 h-4 w-4" />
                                Chỉnh sửa
                            </Button>
                        </div>
                         <div className="space-y-4">
                            {template.fields && template.fields.map(field => (
                                <RenderSubmittedAnswer key={field.id} field={field} answers={existingSubmission.answers} getDisplayValue={getDisplayValue} />
                            ))}
                            {template.fieldGroups && template.fieldGroups.map(group => (
                                <div key={group.id} className="space-y-4 p-4 border-2 border-dashed rounded-lg">
                                    <h5 className="font-bold text-base border-b pb-2">{getDisplayValue(group.title)}</h5>
                                    <div className="space-y-4">
                                        {group.fields.map(field => (
                                            <RenderSubmittedAnswer key={field.id} field={field} answers={existingSubmission.answers} getDisplayValue={getDisplayValue} />
                                        ))}
                                        {group.summary && (
                                             <>
                                                <Separator />
                                                <h6 className="font-semibold text-md mt-4">Tổng kết mục</h6>
                                                <RenderSubmittedAnswer field={group.summary} answers={existingSubmission.answers} getDisplayValue={getDisplayValue} />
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
                    <>
                    <EvaluationSummary template={template} values={watchedValues} getDisplayValue={getDisplayValue} />
                     {evaluationTemplates.length > 1 && (
                        <div className="mb-6 space-y-2">
                            <Label>Chọn mẫu đánh giá</Label>
                            <Select value={selectedTemplateId || ''} onValueChange={setSelectedTemplateId} disabled={isSubmitting || !!existingSubmission}>
                                <SelectTrigger>
                                     <SelectValue placeholder="Chọn một mẫu để sử dụng..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {evaluationTemplates.map(tpl => (
                                        <SelectItem key={tpl.id} value={tpl.id}>
                                            {getDisplayValue(tpl.title)}
                                            {tpl.id === appointmentSetting?.defaultEvaluationTemplateId && " (Mặc định)"}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {!!existingSubmission && <p className="text-[0.8rem] text-muted-foreground">Không thể thay đổi mẫu cho một đánh giá đã được nộp.</p>}
                        </div>
                     )}
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                            
                            {template.fields && template.fields.map(field => (
                                <RenderFormField key={field.id} field={field} control={form.control} getDisplayValue={getDisplayValue} />
                            ))}

                            {template.fieldGroups && template.fieldGroups.map(group => (
                                <div key={group.id} className="p-4 border-2 border-dashed rounded-lg space-y-6">
                                     <h3 className="font-bold text-xl mb-4">{getDisplayValue(group.title)}</h3>
                                    <div className="space-y-6">
                                        {group.fields.map(field => (
                                            <RenderFormField key={field.id} field={field} control={form.control} getDisplayValue={getDisplayValue} />
                                        ))}
                                        {group.summary && (
                                            <>
                                                <Separator className="my-6"/>
                                                <h4 className="font-semibold text-lg">Tổng kết mục</h4>
                                                <RenderFormField field={group.summary} control={form.control} getDisplayValue={getDisplayValue} />
                                            </>
                                        )}
                                    </div>
                                </div>
                            ))}


                            <div className="flex gap-4 pt-4">
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                    {existingSubmission ? 'Cập nhật đánh giá' : 'Nộp đánh giá'}
                                </Button>
                                {existingSubmission && (
                                     <Button type="button" variant="ghost" onClick={() => setIsEditing(false)} disabled={isSubmitting}>Hủy</Button>
                                )}
                                {!existingSubmission && (
                                     <Button type="button" variant="ghost" onClick={() => router.push('/admin/appointments')} disabled={isSubmitting}>Hủy</Button>
                                )}
                            </div>
                        </form>
                    </Form>
                    </>
                )}
            </CardContent>
        </Card>
    )
}
