'use client';

import { Suspense, useMemo } from 'react';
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
import { getSubmissionTemplateById, SubmissionTemplate } from '@/firebase/submissions';
import { uploadFile } from '@/firebase/storage';
import { addDoc, collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { Loader2, ArrowLeft } from 'lucide-react';
import React, { useState, useEffect, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/hooks/use-translation';

function SubmissionPageInternal() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user } = useAuth();
    const { toast } = useToast();
    const { t, language } = useTranslation();

    const [template, setTemplate] = useState<SubmissionTemplate | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const courseId = searchParams.get('courseId');
    const templateId = searchParams.get('templateId');
    const triggerType = searchParams.get('triggerType');

    const formSchema = useMemo(() => {
        if (!template) return z.object({});
        const schemaShape: { [key: string]: z.ZodType<any, any> } = {};
        template.fields.forEach(field => {
            if (field.required) {
                if (field.type === 'file') {
                    schemaShape[field.id] = z.any().refine(file => file instanceof File, "Vui lòng tải lên một tệp.");
                } else {
                    schemaShape[field.id] = z.string().min(1, "Trường này là bắt buộc.");
                }
            } else {
                 schemaShape[field.id] = z.any().optional();
            }
        });
        return z.object(schemaShape);
    }, [template]);

    const form = useForm({
        resolver: zodResolver(formSchema),
    });

    useEffect(() => {
        if (!templateId) {
            toast({ variant: 'destructive', title: "Lỗi", description: "Không tìm thấy ID mẫu." });
            setIsLoading(false);
            return;
        }

        getSubmissionTemplateById(templateId).then(fetchedTemplate => {
            if (fetchedTemplate) {
                setTemplate(fetchedTemplate);
            } else {
                toast({ variant: 'destructive', title: "Lỗi", description: "Không tìm thấy mẫu bài nộp." });
            }
            setIsLoading(false);
        });

    }, [templateId, toast]);

    const getDisplayValue = (field: any) => {
        if (typeof field === 'object' && field) {
            return field[language] || field.vi;
        }
        return field;
    };
    
    const onSubmit = async (data: any) => {
        if (!user || !courseId || !templateId) {
            toast({ variant: "destructive", title: "Lỗi", description: "Thông tin không đầy đủ để nộp bài." });
            return;
        }
        setIsSubmitting(true);

        try {
            const answers: { [key: string]: string } = {};
            for (const field of template!.fields) {
                if (field.type === 'file' && data[field.id] instanceof File) {
                    const fileUrl = await uploadFile(data[field.id], `submissions/${user.uid}/${courseId}`);
                    answers[field.id] = fileUrl;
                } else {
                    answers[field.id] = data[field.id];
                }
            }

            const { firestore } = initializeFirebase();
            const submissionRef = doc(firestore, 'courses', courseId, 'submissions', `${user.uid}_${templateId}`);
            
            await setDoc(submissionRef, {
                userId: user.uid,
                courseId: courseId,
                templateId: templateId,
                answers: answers,
                status: 'pending',
                submittedAt: serverTimestamp(),
            });
            
            toast({ title: "Thành công", description: "Bài nộp của bạn đã được gửi đi." });
            router.push(`/courses/${courseId}`);

        } catch (error) {
            console.error("Lỗi nộp bài:", error);
            toast({ variant: "destructive", title: "Lỗi", description: "Không thể nộp bài. Vui lòng thử lại." });
        } finally {
            setIsSubmitting(false);
        }
    };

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

    return (
        <Card>
            <CardHeader>
                <CardTitle>{getDisplayValue(template.title)}</CardTitle>
                <CardDescription>{getDisplayValue(template.description)}</CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                        {template.fields.map(field => (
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
                                                <Input type="file" onChange={e => formField.onChange(e.target.files?.[0])} />
                                            ) : (
                                                <Input {...formField} />
                                            )}
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        ))}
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
