
'use client';

import { Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from '@/hooks/use-translation';
import { getSubmissionTemplateById, SubmissionTemplate, Submission, getSubmission } from '@/firebase/submissions';
import { getCourseById, Course } from '@/firebase/courses';
import { uploadFile } from '@/firebase/storage';
import { initializeFirebase } from '@/firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { doc, setDoc, serverTimestamp, collection } from 'firebase/firestore';

import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { Loader2, ArrowLeft, Upload, CheckCircle, Clock, XCircle, FileText, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

function SubmissionPageInternal() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user } = useAuth();
    const { toast } = useToast();
    const { t, language } = useTranslation();

    const [template, setTemplate] = useState<SubmissionTemplate | null>(null);
    const [course, setCourse] = useState<Course | null>(null);
    const [existingSubmission, setExistingSubmission] = useState<Submission | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [fileUploads, setFileUploads] = useState<{ [fieldId: string]: File }>({});
    const [uploadProgress, setUploadProgress] = useState<{ [fieldId: string]: number }>({});
    
    const courseId = searchParams.get('courseId');
    const templateId = searchParams.get('templateId');
    const triggerType = searchParams.get('triggerType');

    const formSchema = useMemo(() => {
        if (!template) return z.object({});

        const schema: { [key: string]: z.ZodType<any, any> } = {};
        const allFields = [...(template.fields || []), ...(template.fieldGroups?.flatMap(g => g.fields) || [])];

        allFields.forEach(field => {
            let fieldSchema: z.ZodType<any, any>;
            switch (field.type) {
                case 'email':
                    fieldSchema = z.string().email({ message: "Email không hợp lệ" });
                    break;
                case 'tel':
                    fieldSchema = z.string().regex(/^\d{10,11}$/, { message: "Số điện thoại không hợp lệ" });
                    break;
                case 'file':
                     fieldSchema = z.any(); // File handling is custom
                    break;
                default:
                    fieldSchema = z.string();
            }
            if (field.required) {
                fieldSchema = fieldSchema.min(1, { message: "Trường này là bắt buộc." });
            } else {
                 fieldSchema = fieldSchema.optional();
            }
            schema[field.id] = fieldSchema;
        });

        return z.object(schema);
    }, [template]);

    const form = useForm({
        resolver: zodResolver(formSchema),
        defaultValues: {},
    });

    useEffect(() => {
        if (template) {
            const defaultValues: { [key: string]: any } = {};
            const allFields = [...(template.fields || []), ...(template.fieldGroups?.flatMap(g => g.fields) || [])];
            allFields.forEach(field => {
                defaultValues[field.id] = (existingSubmission && existingSubmission.status === 'rejected') ? '' : (existingSubmission?.answers[field.id] || '');
            });
            form.reset(defaultValues);
        }
    }, [template, form, existingSubmission]);


    useEffect(() => {
        if (!user || !courseId || !templateId) {
            setIsLoading(false);
            return;
        }

        const fetchData = async () => {
            setIsLoading(true);
            try {
                const [templateData, courseData, submissionData] = await Promise.all([
                    getSubmissionTemplateById(templateId),
                    getCourseById(courseId),
                    getSubmission(user.uid, courseId, templateId)
                ]);

                if (!templateData || !courseData) {
                    toast({ variant: 'destructive', title: t('error'), description: "Không tìm thấy thông tin bài nộp hoặc khóa học." });
                    router.push('/courses');
                    return;
                }
                setTemplate(templateData);
                setCourse(courseData);
                setExistingSubmission(submissionData);

            } catch (error) {
                console.error("Lỗi tải dữ liệu trang nộp bài:", error);
                toast({ variant: 'destructive', title: t('error'), description: "Không thể tải dữ liệu." });
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, [user, courseId, templateId, router, toast, t]);

    const handleFileChange = (fieldId: string, e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setFileUploads(prev => ({ ...prev, [fieldId]: file }));
        }
    };

    const getDisplayValue = (field: any) => {
        if (!field) return '';
        if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
            return field[language] || field.vi;
        }
        return field;
    };

    const onSubmit = async (values: { [key: string]: any }) => {
        if (!user || !template || !courseId) return;
        setIsSubmitting(true);
        const { firestore, functions } = initializeFirebase();
        
        try {
            const answers: { [key: string]: string } = { ...values };

            // Upload files first
            const uploadPromises = Object.entries(fileUploads).map(([fieldId, file]) => 
                uploadFile(file, `submissions/${user.uid}/${courseId}`, (progress) => {
                    setUploadProgress(prev => ({ ...prev, [fieldId]: progress }));
                }).then(url => ({ fieldId, url }))
            );

            const uploadedFiles = await Promise.all(uploadPromises);
            uploadedFiles.forEach(({ fieldId, url }) => {
                answers[fieldId] = url;
            });
            
            // Check for auto-approval
            let status: Submission['status'] = 'pending';
            if (template.approvalType === 'auto') {
                 if (template.autoApprovalCriteria?.type === 'on-submit') {
                    status = 'auto-passed';
                 }
            }


            const submissionId = `${user.uid}_${template.id}`;
            const submissionRef = doc(firestore, `courses/${courseId}/submissions`, submissionId);
            
            await setDoc(submissionRef, {
                userId: user.uid,
                courseId,
                templateId: template.id,
                answers,
                status,
                submittedAt: serverTimestamp(),
            }, { merge: true });

            
            // Trigger Slack notification
             const submissionNotificationRef = doc(collection(firestore, 'submissionNotifications'));
             await setDoc(submissionNotificationRef, {
                 submissionPath: submissionRef.path,
                 createdAt: serverTimestamp(),
             });

            toast({ title: "Đã nộp bài!", description: "Bài làm của bạn đã được gửi đi và đang chờ duyệt." });
            
            // If passed, check flow
            if (status === 'auto-passed') {
                const checkFlow = httpsCallable(functions, 'checkAndEnrollUserAfterSubmission');
                await checkFlow({ userId: user.uid, courseId });
                toast({ title: "Đã qua và đã đăng ký!", description: "Bạn đã được ghi danh vào khóa học.", duration: 5000 });
            }

            router.push(`/courses/${courseId}`);

        } catch (error) {
            console.error("Lỗi nộp bài:", error);
            toast({ variant: 'destructive', title: "Nộp bài thất bại", description: "Đã có lỗi xảy ra, vui lòng thử lại." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    if (isLoading) {
        return <Card><CardHeader><Skeleton className="h-8 w-3/4" /></CardHeader><CardContent><div className="space-y-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-24 w-full" /><Skeleton className="h-10 w-1/3" /></div></CardContent></Card>;
    }
    
    if (!template || !course) {
        return <p>Không tìm thấy thông tin bài nộp.</p>;
    }

    if (existingSubmission && existingSubmission.status !== 'rejected') {
        const getStatusContent = () => {
            switch(existingSubmission.status) {
                case 'pending': return { icon: <Clock className="w-16 h-16 text-yellow-500 mb-4" />, title: "Đang chờ duyệt", desc: "Bài làm của bạn đã được gửi và đang chờ giáo viên phê duyệt." };
                case 'approved': return { icon: <CheckCircle className="w-16 h-16 text-green-500 mb-4" />, title: "Đã được duyệt!", desc: "Bài làm của bạn đã được phê duyệt. Bạn có thể tiếp tục khóa học." };
                case 'auto-passed': return { icon: <CheckCircle className="w-16 h-16 text-green-500 mb-4" />, title: "Tự động qua!", desc: "Bài làm của bạn đã đáp ứng tiêu chí và được tự động phê duyệt. Bạn đã được ghi danh." };
                default: return { icon: <FileText className="w-16 h-16 text-gray-500 mb-4" />, title: "Đã nộp", desc: "Bạn đã nộp bài cho yêu cầu này." };
            }
        };
        const { icon, title, desc } = getStatusContent();
        return (
            <Card>
                <CardHeader>
                    <Button variant="ghost" onClick={() => router.push(`/courses/${courseId}`)} className="absolute top-4 left-4">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        {t('back_to_course')}
                    </Button>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center p-8 text-center">
                    {icon}
                    <CardTitle className="text-2xl mb-2">{title}</CardTitle>
                    <CardDescription>{desc}</CardDescription>
                </CardContent>
            </Card>
        );
    }
    
    const renderField = (field: any) => {
        const fieldName = field.id;
        const fieldType = field.type;
        const fieldLabel = getDisplayValue(field.label);

        return (
            <FormField
                key={fieldName}
                control={form.control}
                name={fieldName}
                render={({ field: formField }) => (
                    <FormItem>
                        <FormLabel>{fieldLabel} {field.required && <span className="text-destructive">*</span>}</FormLabel>
                        <FormControl>
                            <>
                                {fieldType === 'textarea' && <Textarea placeholder={`Nhập ${fieldLabel.toLowerCase()}...`} {...formField} />}
                                {['text', 'email', 'tel', 'date'].includes(fieldType) && <Input type={fieldType} placeholder={`Nhập ${fieldLabel.toLowerCase()}...`} {...formField} />}
                                {fieldType === 'file' && (
                                    <div className="flex flex-col gap-2">
                                        <Input type="file" onChange={(e) => handleFileChange(fieldName, e)} />
                                        {uploadProgress[fieldName] > 0 && <Progress value={uploadProgress[fieldName]} />}
                                    </div>
                                )}
                                {fieldType === 'radio' && field.options && (
                                    <RadioGroup onValueChange={formField.onChange} defaultValue={formField.value} className="flex flex-col space-y-1">
                                        {field.options.map((opt: any, index: number) => (
                                             <FormItem key={`${fieldName}-${index}`} className="flex items-center space-x-3 space-y-0">
                                                <FormControl>
                                                    <RadioGroupItem value={getDisplayValue(opt.text)} />
                                                </FormControl>
                                                <FormLabel className="font-normal">{getDisplayValue(opt.text)}</FormLabel>
                                            </FormItem>
                                        ))}
                                    </RadioGroup>
                                )}
                            </>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        );
    };

    return (
        <Card>
            <CardHeader>
                <Button variant="ghost" onClick={() => router.push(`/courses/${courseId}`)} className="absolute top-4 left-4">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    {t('back_to_course')}
                </Button>
                <CardTitle className="text-center pt-12">{getDisplayValue(template.title)}</CardTitle>
                <CardDescription className="text-center prose prose-sm dark:prose-invert max-w-none mx-auto" dangerouslySetInnerHTML={{ __html: getDisplayValue(template.description) }} />
                {existingSubmission?.status === 'rejected' && (
                    <div className="!mt-4">
                        <Badge variant="destructive" className="flex items-center gap-2 text-base p-2 justify-center">
                            <AlertCircle className="h-4 w-4" />
                            Bài nộp trước đó của bạn đã bị từ chối. Vui lòng nộp lại.
                        </Badge>
                    </div>
                )}
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                        {template.fields && template.fields.length > 0 && template.fields.map(renderField)}

                        {template.fieldGroups && template.fieldGroups.map(group => (
                            <div key={group.id} className="space-y-4 rounded-lg border p-4">
                                <h3 className="font-semibold text-lg">{getDisplayValue(group.title)}</h3>
                                {group.fields.map(renderField)}
                            </div>
                        ))}

                        <Button type="submit" disabled={isSubmitting} className="w-full">
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Nộp bài
                        </Button>
                    </form>
                </Form>
            </CardContent>
        </Card>
    );
}


export default function SubmissionPage() {
    return (
        <Suspense fallback={<Card><CardHeader><Skeleton className="h-8 w-3/4" /></CardHeader><CardContent><div className="space-y-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-24 w-full" /><Skeleton className="h-10 w-1/3" /></div></CardContent></Card>}>
            <SubmissionPageInternal />
        </Suspense>
    );
}

    