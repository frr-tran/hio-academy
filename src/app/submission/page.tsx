'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, ArrowLeft, File as FileIcon } from 'lucide-react';
import React, { useState, useEffect, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { getSubmissionTemplateById, SubmissionTemplate } from '@/firebase/submissions';
import { createSubmission, getSubmission } from '@/firebase/submissions';
import { checkAndEnrollUserAfterSubmission } from '@/firebase/submissions';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

function SubmissionForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user } = useAuth();
    const { toast } = useToast();
    const { t, language } = useTranslation();

    const [template, setTemplate] = useState<SubmissionTemplate | null>(null);
    const [previousSubmission, setPreviousSubmission] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const courseId = searchParams.get('courseId');
    const templateId = searchParams.get('templateId');
    const triggerType = searchParams.get('triggerType');

    const form = useForm();
    const { register, handleSubmit, setValue, formState: { errors } } = form;

    useEffect(() => {
        if (!templateId || !courseId || !user) {
            setIsLoading(false);
            return;
        }

        async function fetchData() {
            try {
                const fetchedTemplate = await getSubmissionTemplateById(templateId);
                setTemplate(fetchedTemplate || null);

                const submissionId = `${user.uid}_${templateId}`;
                const existingSubmission = await getSubmission(courseId, submissionId);
                setPreviousSubmission(existingSubmission);

                if (existingSubmission?.answers) {
                    for (const fieldId in existingSubmission.answers) {
                        setValue(fieldId, existingSubmission.answers[fieldId]);
                    }
                }

            } catch (error) {
                toast({ variant: 'destructive', title: t('error'), description: "Không thể tải mẫu bài nộp." });
            } finally {
                setIsLoading(false);
            }
        }

        fetchData();
    }, [templateId, courseId, user, toast, t, setValue]);

    const getDisplayValue = (field: any) => {
        if (typeof field === 'object' && field !== null) {
            return field[language] || field.vi;
        }
        return field;
    };

    const onSubmit = async (data: any) => {
        if (!user || !template || !courseId) return;

        setIsSubmitting(true);
        const answers: { [key: string]: string | File } = {};
        let allFieldsValid = true;

        const allFields = [...(template.fields || []), ...(template.fieldGroups || []).flatMap(g => g.fields)];

        for (const field of allFields) {
            const value = data[field.id];
            if (field.type === 'file') {
                if (value instanceof FileList && value.length > 0) {
                    answers[field.id] = value[0];
                } else if (field.required && !previousSubmission?.answers?.[field.id]) {
                    form.setError(field.id, { type: "required", message: "Trường này là bắt buộc." });
                    allFieldsValid = false;
                }
            } else {
                if (field.required && !value) {
                     form.setError(field.id, { type: "required", message: "Trường này là bắt buộc." });
                    allFieldsValid = false;
                }
                answers[field.id] = value || "";
            }
        }

        if (!allFieldsValid) {
            setIsSubmitting(false);
            return;
        }

        try {
            await createSubmission({
                userId: user.uid,
                courseId: courseId,
                templateId: template.id,
                answers: answers,
                triggerType: triggerType as any,
            });

            toast({ title: "Thành công", description: "Bài nộp của bạn đã được gửi." });
            
            // Trigger Cloud Function to check flow status
            await checkAndEnrollUserAfterSubmission(user.uid, courseId);

            router.push(`/courses/${courseId}`);

        } catch (error) {
            console.error("Submission error:", error);
            toast({ variant: "destructive", title: "Lỗi", description: "Đã xảy ra lỗi khi nộp bài." });
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isLoading) {
        return <Card><CardHeader><Skeleton className="h-8 w-3/4" /></CardHeader><CardContent><Skeleton className="h-48 w-full" /></CardContent></Card>;
    }

    if (!template) {
        return <Card><CardContent className="p-8 text-center">{t('template_not_found')}</CardContent></Card>;
    }

    const renderField = (field: any) => {
        const fieldName = field.id;
        const label = getDisplayValue(field.label);
        const errorMessage = (errors[fieldName] as any)?.message;

        return (
            <FormItem key={fieldName}>
                <FormLabel htmlFor={fieldName} className={field.required ? "after:content-['*'] after:ml-0.5 after:text-red-500" : ""}>{label}</FormLabel>
                <FormControl>
                    {field.type === 'text' ? (
                        <Input id={fieldName} {...register(fieldName, { required: field.required })} />
                    ) : field.type === 'textarea' ? (
                        <Textarea id={fieldName} {...register(fieldName, { required: field.required })} />
                    ) : field.type === 'file' ? (
                        <div>
                            <Input id={fieldName} type="file" {...register(fieldName, { required: field.required && !previousSubmission?.answers?.[fieldName] })} />
                            {previousSubmission?.answers?.[fieldName] && (
                                    <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <div className="mt-2 text-sm">
                                            <Button variant="link" className="p-0 h-auto"><FileIcon className="mr-2 h-4 w-4" /> Xem file đã nộp</Button>
                                        </div>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>File đã nộp</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                Đây là file bạn đã nộp trước đó.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <div className="my-4">
                                            <a href={previousSubmission.answers[fieldName]} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline break-all">
                                                {previousSubmission.answers[fieldName]}
                                            </a>
                                        </div>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>Đóng</AlertDialogCancel>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            )}
                        </div>
                    ) : (
                         <Input id={fieldName} {...register(fieldName, { required: field.required })} />
                    )}
                </FormControl>
                {errorMessage && <FormMessage>{errorMessage}</FormMessage>}
            </FormItem>
        );
    };

    return (
        <Card>
            <CardHeader>
                <Button variant="ghost" onClick={() => router.back()} className="absolute top-4 left-4 h-auto p-1">
                    <ArrowLeft className="mr-2 h-4 w-4" /> {t('go_back')}
                </Button>
                <CardTitle className="pt-12 text-center">{getDisplayValue(template.title)}</CardTitle>
                <CardDescription className="text-center prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: getDisplayValue(template.description) }} />
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                        {template.fields?.map(field => renderField(field))}
                        {template.fieldGroups?.map(group => (
                            <div key={group.id} className="space-y-4 rounded-lg border p-4">
                                <h3 className="font-semibold">{getDisplayValue(group.title)}</h3>
                                {group.fields.map(field => renderField(field))}
                            </div>
                        ))}

                        <Button type="submit" disabled={isSubmitting} className="w-full">
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {previousSubmission ? "Cập nhật bài nộp" : "Nộp bài"}
                        </Button>
                    </form>
                </Form>
            </CardContent>
        </Card>
    );
}

export default function SubmissionPage() {
    return (
        <Suspense fallback={<Card><CardContent><Loader2 className="m-auto h-8 w-8 animate-spin"/></CardContent></Card>}>
            <SubmissionForm />
        </Suspense>
    );
}
