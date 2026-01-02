'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, ArrowLeft, File as FileIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { getSubmissionTemplateById, SubmissionTemplate, SubmissionTemplateField, SubmissionTemplateFieldGroup } from '@/firebase/submissions';
import { createSubmission, getSubmission, checkAndEnrollUserAfterSubmission } from '@/firebase/submissions';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';

type FormData = { [fieldId: string]: string };
type FileData = { [fieldId: string]: File };

function SubmissionForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user } = useAuth();
    const { toast } = useToast();
    const { t, language } = useTranslation();

    const [template, setTemplate] = useState<SubmissionTemplate | null>(null);
    const [previousAnswers, setPreviousAnswers] = useState<FormData>({});
    const [formData, setFormData] = useState<FormData>({});
    const [fileData, setFileData] = useState<FileData>({});
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const courseId = searchParams.get('courseId');
    const templateId = searchParams.get('templateId');
    const triggerType = searchParams.get('triggerType');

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
                if (existingSubmission?.answers) {
                    setPreviousAnswers(existingSubmission.answers);
                    setFormData(existingSubmission.answers);
                }
            } catch (error) {
                toast({ variant: 'destructive', title: t('error'), description: "Không thể tải mẫu bài nộp." });
            } finally {
                setIsLoading(false);
            }
        }
        fetchData();
    }, [templateId, courseId, user, toast, t]);

    const getDisplayValue = (field: any) => {
        if (typeof field === 'object' && field !== null) {
            return field[language] || field.vi;
        }
        return field;
    };

    const handleInputChange = (fieldId: string, value: string) => {
        setFormData(prev => ({ ...prev, [fieldId]: value }));
    };

    const handleFileChange = (fieldId: string, file: File | null) => {
        if (file) {
            setFileData(prev => ({ ...prev, [fieldId]: file }));
        }
    };
    
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user || !template || !courseId) return;
        setIsSubmitting(true);
    
        const allFields: SubmissionTemplateField[] = [
            ...(template.fields || []),
            ...(template.fieldGroups || []).flatMap(g => g.fields)
        ];
    
        // Validation check
        for (const field of allFields) {
            if (field.required) {
                const hasTextValue = formData[field.id] && formData[field.id].trim() !== '';
                const hasFileValue = !!fileData[field.id] || (previousAnswers[field.id] && !fileData[field.id]);
    
                if (field.type === 'file' && !hasFileValue) {
                    toast({ variant: "destructive", title: "Lỗi", description: `Trường "${getDisplayValue(field.label)}" là bắt buộc.` });
                    setIsSubmitting(false);
                    return;
                }
                if (field.type !== 'file' && !hasTextValue) {
                    toast({ variant: "destructive", title: "Lỗi", description: `Trường "${getDisplayValue(field.label)}" là bắt buộc.` });
                    setIsSubmitting(false);
                    return;
                }
            }
        }
    
        try {
            const answersToSubmit: { [fieldId: string]: string | File } = { ...formData };
            // Add new files to be submitted
            for (const fieldId in fileData) {
                answersToSubmit[fieldId] = fileData[fieldId];
            }
            // Retain old file URLs if no new file is uploaded
            for (const fieldId in previousAnswers) {
                const fieldDefinition = allFields.find(f => f.id === fieldId);
                if (fieldDefinition?.type === 'file' && !fileData[fieldId]) {
                    answersToSubmit[fieldId] = previousAnswers[fieldId];
                }
            }
    
            const submissionId = await createSubmission({
                userId: user.uid,
                courseId: courseId,
                templateId: template.id,
                answers: answersToSubmit,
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
    
    const renderField = (field: SubmissionTemplateField) => {
        const label = getDisplayValue(field.label);
        const value = formData[field.id] || '';
        const prevFileUrl = previousAnswers[field.id] || null;

        return (
            <div key={field.id} className="space-y-2">
                <label htmlFor={field.id} className={`font-medium ${field.required ? "after:content-['*'] after:ml-0.5 after:text-red-500" : ""}`}>{label}</label>
                {field.type === 'textarea' ? (
                    <Textarea id={field.id} value={value} onChange={(e) => handleInputChange(field.id, e.target.value)} />
                ) : field.type === 'file' ? (
                    <div>
                        <Input id={field.id} type="file" onChange={(e) => handleFileChange(field.id, e.target.files?.[0] || null)} />
                        {fileData[field.id] && <p className="mt-2 text-sm text-green-600">Đã chọn file mới: {fileData[field.id].name}</p>}
                        {!fileData[field.id] && prevFileUrl && (
                             <div className="mt-2 text-sm text-muted-foreground">
                                <p>Tệp đã nộp: 
                                    <a href={prevFileUrl} target="_blank" rel="noopener noreferrer" className="ml-1 text-primary hover:underline">{decodeURIComponent(prevFileUrl.split('%2F').pop().split('?')[0])}</a>
                                </p>
                            </div>
                        )}
                    </div>
                ) : (
                    <Input id={field.id} type={field.type} value={value} onChange={(e) => handleInputChange(field.id, e.target.value)} />
                )}
            </div>
        );
    }
    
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
                <form onSubmit={handleSubmit} className="space-y-6">
                    {template.fields?.map(field => renderField(field))}
                    {template.fieldGroups?.map(group => (
                        <div key={group.id} className="space-y-4 rounded-lg border p-4">
                            <h3 className="font-semibold">{getDisplayValue(group.title)}</h3>
                            {group.fields.map(field => renderField(field))}
                        </div>
                    ))}
                    <Button type="submit" disabled={isSubmitting} className="w-full">
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {Object.keys(previousAnswers).length > 0 ? "Cập nhật bài nộp" : "Nộp bài"}
                    </Button>
                </form>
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
