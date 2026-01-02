'use client';

import { Suspense, useMemo, useEffect, useState, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import React from 'react';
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { Loader2, ArrowLeft, Upload, CheckCircle, Clock, XCircle, FileText, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

// Helper to build the Zod schema dynamically
const buildSchema = (template: SubmissionTemplate) => {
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
                fieldSchema = z.any(); // Custom handling for files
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
};

// Helper to get default values, ensuring no undefined values are passed
const getDefaultValues = (template: SubmissionTemplate, existingSubmission?: Submission | null) => {
    if (!template) return {};
    const values: { [key: string]: any } = {};
    const allFields = [...(template.fields || []), ...(template.fieldGroups?.flatMap(g => g.fields) || [])];
    allFields.forEach(field => {
        values[field.id] = existingSubmission?.answers[field.id] || '';
    });
    return values;
};


interface SubmissionFormProps {
    template: SubmissionTemplate;
    courseId: string;
    triggerType: string | null;
    existingSubmission: Submission | null;
}

function SubmissionForm({ template, courseId, triggerType, existingSubmission }: SubmissionFormProps) {
    const router = useRouter();
    const { user } = useAuth();
    const { toast } = useToast();
    const { t, language } = useTranslation();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [fileUploads, setFileUploads] = useState<{ [fieldId: string]: File }>({});
    const [uploadProgress, setUploadProgress] = useState<{ [fieldId: string]: number }>({});
    
    const formSchema = useMemo(() => buildSchema(template), [template]);
    const form = useForm({
        resolver: zodResolver(formSchema),
        defaultValues: getDefaultValues(template, existingSubmission),
    });

    const getDisplayValue = (field: any) => {
        if (!field) return '';
        if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
            return field[language] || field.vi;
        }
        return field;
    };

    const handleFileChange = (fieldId: string, e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setFileUploads(prev => ({ ...prev, [fieldId]: file }));
        }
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
            
            let status: Submission['status'] = 'pending';
            if (template.approvalType === 'auto' && template.autoApprovalCriteria?.type === 'on-submit') {
                status = 'auto-passed';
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

            const submissionNotificationRef = doc(collection(firestore, 'submissionNotifications'));
            await setDoc(submissionNotificationRef, {
                submissionPath: submissionRef.path,
                createdAt: serverTimestamp(),
            });

            toast({ title: "Đã nộp bài!", description: "Bài làm của bạn đã được gửi và đang chờ duyệt." });
            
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
                                {fieldType === 'textarea' && (
                                    <Textarea
                                        placeholder={`Nhập ${fieldLabel.toLowerCase()}...`}
                                        {...formField}
                                    />
                                )}
                                {['text', 'email', 'tel', 'date'].includes(fieldType) && (
                                    <Input
                                        type={fieldType}
                                        placeholder={`Nhập ${fieldLabel.toLowerCase()}...`}
                                        {...formField}
                                    />
                                )}
                                {fieldType === 'file' && (
                                    <div className="flex flex-col gap-2">
                                        <Input type="file" onChange={(e) => handleFileChange(fieldName, e)} />
                                        {uploadProgress[fieldName] > 0 && <Progress value={uploadProgress[fieldName]} />}
                                    </div>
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
    );
}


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

    const courseId = searchParams.get('courseId');
    const templateId = searchParams.get('templateId');
    const triggerType = searchParams.get('triggerType');
    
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

    const getDisplayValue = (field: any) => {
        if (!field) return '';
        if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
            return field[language] || field.vi;
        }
        return field;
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
                <SubmissionForm 
                    template={template} 
                    courseId={courseId!}
                    triggerType={triggerType}
                    existingSubmission={existingSubmission}
                />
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