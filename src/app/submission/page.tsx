'use client';

import { Suspense, useMemo, useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { getSubmissionTemplateById, SubmissionTemplate, getSubmission, Submission } from '@/firebase/submissions';
import { uploadFile } from '@/firebase/storage';
import { addDoc, collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { Loader2, ArrowLeft, Clock, CheckCircle, XCircle } from 'lucide-react';
import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/hooks/use-translation';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';


function SubmissionStatusDisplay({ submission, courseId, onRetry }: { submission: Submission, courseId: string, onRetry: () => void }) {
    const { t } = useTranslation();

    const getStatusInfo = () => {
        switch (submission.status) {
            case 'pending':
                return {
                    icon: <Clock className="w-12 h-12 text-yellow-500" />,
                    title: "Bài nộp đang chờ duyệt",
                    description: "Bạn đã nộp bài thành công. Vui lòng chờ giáo viên xem xét và phê duyệt.",
                    badge: <Badge variant="secondary">{t('status_pending')}</Badge>
                };
            case 'approved':
            case 'auto-passed':
                return {
                    icon: <CheckCircle className="w-12 h-12 text-green-500" />,
                    title: "Bài nộp đã được duyệt",
                    description: "Chúc mừng! Bài nộp của bạn đã được phê duyệt. Bạn có thể tiếp tục khóa học.",
                    badge: <Badge>{t('status_approved')}</Badge>
                };
            case 'rejected':
                 return {
                    icon: <XCircle className="w-12 h-12 text-destructive" />,
                    title: "Bài nộp đã bị từ chối",
                    description: "Rất tiếc, bài nộp của bạn chưa đạt yêu cầu. Vui lòng xem lại và thử lại.",
                    badge: <Badge variant="destructive">{t('status_rejected')}</Badge>
                };
            default:
                return {
                    icon: <Clock className="w-12 h-12 text-muted-foreground" />,
                    title: "Đã nộp bài",
                    description: "Trạng thái bài nộp của bạn đang được cập nhật.",
                    badge: <Badge variant="outline">{submission.status}</Badge>
                };
        }
    };

    const { icon, title, description, badge } = getStatusInfo();

    return (
         <Card>
            <CardContent className="flex flex-col items-center justify-center p-8 text-center space-y-4">
                {icon}
                <h2 className="text-xl font-semibold">{title}</h2>
                <p className="text-muted-foreground">{description}</p>
                {badge}
                <div className="pt-4 flex gap-4">
                    <Button asChild>
                        <Link href={`/courses/${courseId}`}>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            {t('back_to_course')}
                        </Link>
                    </Button>
                    {submission.status === 'rejected' && (
                        <Button variant="outline" onClick={onRetry}>
                            {t('retry')}
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}

function SubmissionPageInternal() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user } = useAuth();
    const { toast } = useToast();
    const { t, language } = useTranslation();

    const [template, setTemplate] = useState<SubmissionTemplate | null>(null);
    const [existingSubmission, setExistingSubmission] = useState<Submission | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const courseId = searchParams.get('courseId');
    const templateId = searchParams.get('templateId');
    const triggerType = searchParams.get('triggerType');

    useEffect(() => {
        const fetchInitialData = async () => {
            if (!user || !courseId || !templateId) {
                setIsLoading(false);
                return;
            }
            setIsLoading(true);
            try {
                const [templateData, submissionData] = await Promise.all([
                    getSubmissionTemplateById(templateId),
                    getSubmission(user.uid, courseId, templateId)
                ]);

                if (templateData) {
                    setTemplate(templateData);
                } else {
                    toast({ variant: 'destructive', title: "Lỗi", description: "Không tìm thấy mẫu bài nộp." });
                }

                if (submissionData) {
                    setExistingSubmission(submissionData);
                }

            } catch (error) {
                 toast({ variant: 'destructive', title: "Lỗi", description: "Không thể tải dữ liệu bài nộp." });
            } finally {
                setIsLoading(false);
            }
        };

        fetchInitialData();
    }, [user, courseId, templateId, toast]);

    const formSchema = useMemo(() => {
        if (!template) return z.object({});
    
        const schemaShape: { [key: string]: z.ZodType<any, any> } = {};
        const allFields = [...(template.fields || []), ...(template.fieldGroups?.flatMap(g => g.fields) || [])];
    
        allFields.forEach(field => {
            if (!field.required) {
                schemaShape[field.id] = z.any().optional();
                return;
            }
    
            // Handle required fields
            switch (field.type) {
                case 'file':
                    // For file uploads, check if a file is selected
                    schemaShape[field.id] = z.any().refine(fileList => fileList instanceof FileList && fileList.length > 0, "Vui lòng tải lên một tệp.");
                    break;
                case 'email':
                    schemaShape[field.id] = z.string({ required_error: "Trường này là bắt buộc." }).email("Email không hợp lệ.");
                    break;
                case 'radio':
                case 'text':
                case 'textarea':
                case 'tel':
                case 'datetime-local':
                    schemaShape[field.id] = z.string({ required_error: "Trường này là bắt buộc." }).min(1, "Trường này là bắt buộc.");
                    break;
                case 'checkbox':
                    schemaShape[field.id] = z.boolean().refine(val => val === true, "Bạn phải đồng ý với điều khoản này.");
                    break;
                default:
                    schemaShape[field.id] = z.any();
                    break;
            }
        });
    
        return z.object(schemaShape);
    }, [template]);

    const form = useForm({
        resolver: zodResolver(formSchema),
        defaultValues: useMemo(() => {
            if (!template) return {};
            const defaults: { [key: string]: any } = {};
            const allFields = [...(template.fields || []), ...(template.fieldGroups?.flatMap(g => g.fields) || [])];
            allFields.forEach(field => {
                defaults[field.id] = undefined; // Use undefined for better handling with react-hook-form
            });
            return defaults;
        }, [template])
    });

    const getDisplayValue = (field: any) => {
        if (typeof field === 'object' && field) {
            return field[language] || field.vi;
        }
        return field;
    };
    
    const onSubmit = async (data: any) => {
        if (!user || !courseId || !templateId || !template) {
            toast({ variant: "destructive", title: "Lỗi", description: "Thông tin không đầy đủ để nộp bài." });
            return;
        }
        setIsSubmitting(true);

        try {
            const answers: { [key: string]: string } = {};
            const allFields = [...(template.fields || []), ...(template.fieldGroups?.flatMap(g => g.fields) || [])];

            for (const field of allFields) {
                if (data[field.id] !== undefined && data[field.id] !== null) {
                    if (field.type === 'file' && data[field.id] instanceof FileList && data[field.id].length > 0) {
                        const fileUrl = await uploadFile(data[field.id][0], `submissions/${user.uid}`);
                        answers[field.id] = fileUrl;
                    } else if (data[field.id]){
                        answers[field.id] = data[field.id];
                    }
                }
            }

            const { firestore } = initializeFirebase();
            const submissionId = `${user.uid}_${templateId}`;
            const submissionRef = doc(firestore, 'courses', courseId, 'submissions', submissionId);
            
            let status: Submission['status'] = 'pending';
            if (template.approvalType === 'auto') {
                if (template.autoApprovalCriteria?.type === 'on-submit') {
                    status = 'auto-passed';
                }
            }
            
            const submissionData = {
                userId: user.uid,
                courseId: courseId,
                templateId: templateId,
                answers: answers,
                status,
                submittedAt: serverTimestamp(),
            };

            await setDoc(submissionRef, submissionData);
            
            if (status === 'pending') {
              const notificationTriggerRef = collection(firestore, 'submissionNotifications');
              await addDoc(notificationTriggerRef, {
                  submissionPath: submissionRef.path,
                  createdAt: serverTimestamp(),
              });
            }

            setExistingSubmission({ ...submissionData, id: submissionRef.id, submittedAt: new Date() } as unknown as Submission);

            toast({ title: "Thành công", description: "Bài nộp của bạn đã được gửi đi." });
            
            if (status === 'auto-passed') {
                const functions = getFunctions();
                const checkAndEnroll = httpsCallable(functions, 'checkAndEnrollUserAfterSubmission');
                const result = await checkAndEnroll({ userId: user.uid, courseId });
                const resultData = result.data as any;

                if (resultData.status === 'enrolled') {
                    toast({ title: "Đã đăng ký!", description: "Bạn đã hoàn thành yêu cầu và được ghi danh vào khóa học." });
                    router.push(`/courses/${courseId}`);
                } else {
                    router.refresh();
                }
            }

        } catch (error) {
            console.error("Lỗi nộp bài:", error);
            toast({ variant: "destructive", title: "Lỗi", description: "Không thể nộp bài. Vui lòng thử lại." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const renderField = (field: any) => (
         <FormField
            key={field.id}
            control={form.control}
            name={field.id}
            render={({ field: formField }) => (
                <FormItem>
                    <FormLabel>{getDisplayValue(field.label)} {field.required && <span className="text-destructive">*</span>}</FormLabel>
                    <FormControl>
                        {field.type === 'textarea' ? (
                            <Textarea {...formField} />
                        ) : field.type === 'file' ? (
                            <Input type="file" {...form.register(field.id)} />
                        ) : field.type === 'checkbox' ? (
                            <div className="flex items-center space-x-2">
                                <Checkbox id={field.id} onCheckedChange={formField.onChange} checked={formField.value} />
                                <label htmlFor={field.id} className="text-sm font-normal leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                    {getDisplayValue(field.options?.[0]?.text) || getDisplayValue(field.label)}
                                </label>
                            </div>
                        ) : field.type === 'radio' ? (
                            <RadioGroup
                                onValueChange={formField.onChange}
                                defaultValue={formField.value}
                                className="flex flex-col space-y-1"
                            >
                                {field.options?.map((option: any, index: number) => {
                                    const optionValue = getDisplayValue(option.text);
                                    return (
                                        <FormItem key={index} className="flex items-center space-x-3 space-y-0">
                                            <FormControl>
                                                <RadioGroupItem value={optionValue} />
                                            </FormControl>
                                            <FormLabel className="font-normal">{optionValue}</FormLabel>
                                        </FormItem>
                                    );
                                })}
                            </RadioGroup>
                        ) : (
                            <Input type={field.type} {...formField} />
                        )}
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />
    );


    if (isLoading) {
        return (
            <Card>
                <CardHeader><Skeleton className="h-8 w-3/4" /></CardHeader>
                <CardContent className="space-y-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-24 w-full" />
                    <Skeleton className="h-10 w-1/3" />
                </CardContent>
            </Card>
        );
    }
    
    if (!template) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Không tìm thấy mẫu</CardTitle>
                </CardHeader>
                 <CardContent>
                    <p>Mẫu bài nộp được yêu cầu không tồn tại.</p>
                     <Button onClick={() => router.back()} className="mt-4">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Quay lại
                    </Button>
                 </CardContent>
            </Card>
        )
    }

    if (existingSubmission) {
        return <SubmissionStatusDisplay submission={existingSubmission} courseId={courseId!} onRetry={() => setExistingSubmission(null)} />;
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>{getDisplayValue(template.title)}</CardTitle>
                <CardDescription>{getDisplayValue(template.description)}</CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                        {template.fields && template.fields.length > 0 && (
                            <div className="space-y-6">
                                {template.fields.map(renderField)}
                            </div>
                        )}

                        {template.fieldGroups && template.fieldGroups.length > 0 && (
                            <div className="space-y-8">
                                {template.fieldGroups.map(group => (
                                    <div key={group.id} className="space-y-4 p-4 border rounded-lg bg-muted/20">
                                        <h3 className="text-lg font-semibold">{getDisplayValue(group.title)}</h3>
                                        {group.fields.map(renderField)}
                                    </div>
                                ))}
                            </div>
                        )}
                        
                        <div className="flex gap-4">
                            <Button type="submit" disabled={isSubmitting}>
                                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Nộp bài
                            </Button>
                            <Button type="button" variant="ghost" onClick={() => router.back()}>
                                Hủy
                            </Button>
                        </div>
                    </form>
                </Form>
            </CardContent>
        </Card>
    );
}

export default function SubmissionPage() {
    return (
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
            <SubmissionPageInternal />
        </Suspense>
    )
}

    