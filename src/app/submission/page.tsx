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
import { createSubmission, getSubmission, checkAndEnrollUserAfterSubmission } from '@/firebase/submissions';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';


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

        const allTemplateFields = [...(template.fields || []), ...(template.fieldGroups || []).flatMap(g => g.fields)];
        const fieldMap = new Map(allTemplateFields.map(f => [f.id, f]));

        const answers: { [key: string]: string | File } = {};
        let allFieldsValid = true;
        
        // Iterate over submitted form data keys
        for (const fieldId of Object.keys(data)) {
            const fieldDefinition = fieldMap.get(fieldId);
            if (!fieldDefinition) continue;

            const value = data[fieldId];

            if (fieldDefinition.type === 'file') {
                if (value instanceof FileList && value.length > 0) {
                    answers[fieldId] = value[0];
                } else if (!previousSubmission?.answers?.[fieldId] && fieldDefinition.required) {
                    form.setError(fieldId, { type: "required", message: "Trường này là bắt buộc." });
                    allFieldsValid = false;
                } else if (previousSubmission?.answers?.[fieldId]) {
                    // If a file was already submitted and not replaced, keep the old URL
                    answers[fieldId] = previousSubmission.answers[fieldId];
                }
            } else {
                if (fieldDefinition.required && !value) {
                    form.setError(fieldId, { type: "required", message: "Trường này là bắt buộc." });
                    allFieldsValid = false;
                }
                answers[fieldId] = value || "";
            }
        }
        
        if (!allFieldsValid) {
            setIsSubmitting(false);
            toast({ variant: "destructive", title: "Lỗi", description: "Vui lòng điền tất cả các trường bắt buộc." });
            return;
        }

        try {
            const submissionId = await createSubmission({
                userId: user.uid,
                courseId: courseId,
                templateId: template.id,
                answers: answers,
                triggerType: triggerType as any,
            });

            // Trigger notification
            const { firestore } = initializeFirebase();
            await addDoc(collection(firestore, 'submissionNotifications'), {
                submissionPath: `courses/${courseId}/submissions/${submissionId}`,
                createdAt: serverTimestamp(),
            });

            toast({ title: "Thành công", description: "Bài nộp của bạn đã được gửi." });
            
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
                           <Input id={fieldName} type="file" {...register(fieldName)} />
                            {previousSubmission?.answers?.[fieldName] && (
                                <div className="mt-2 text-sm text-muted-foreground">
                                    <p>Tệp đã nộp: 
                                        <a href={previousSubmission.answers[fieldName]} target="_blank" rel="noopener noreferrer" className="ml-1 text-primary hover:underline">{decodeURIComponent(previousSubmission.answers[fieldName].split('%2F').pop().split('?')[0])}</a>
                                    </p>
                                </div>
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
