'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, ArrowLeft, File as FileIcon, Clock, CheckCircle, XCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { getSubmissionTemplateById, SubmissionTemplate, SubmissionTemplateField, SubmissionTemplateFieldGroup, Submission } from '@/firebase/submissions';
import { createSubmission, getSubmission, checkAndEnrollUserAfterSubmission } from '@/firebase/submissions';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';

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
    const [submissionStatus, setSubmissionStatus] = useState<Submission['status'] | null>(null);
    const [isRetrying, setIsRetrying] = useState(false);

    const courseId = searchParams.get('courseId');
    const templateId = searchParams.get('templateId');
    const triggerType = searchParams.get('triggerType');

    useEffect(() => {
        if (!templateId || !courseId || !user) {
            setIsLoading(false);
            return;
        }

        async function fetchData() {
            setIsLoading(true); // Ensure loading is true at the start
            try {
                const fetchedTemplate = await getSubmissionTemplateById(templateId);
                
                if (fetchedTemplate) {
                    setTemplate(fetchedTemplate);
                    const submissionId = `${user!.uid}_${templateId}`;
                    const existingSubmission = await getSubmission(courseId!, submissionId);
                    if (existingSubmission) {
                        setPreviousAnswers(existingSubmission.answers);
                        setFormData(existingSubmission.answers);
                        setSubmissionStatus(existingSubmission.status);
                    } else {
                        setSubmissionStatus(null);
                    }
                } else {
                    setTemplate(null); // Explicitly set to null if not found
                }

            } catch (error) {
                toast({ variant: 'destructive', title: t('error'), description: "Không thể tải mẫu bài nộp." });
                setTemplate(null);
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
            const answersToSubmit = { ...formData };
            const filesToUpload: { fieldId: string, file: File }[] = [];
            
            for (const fieldId in fileData) {
                filesToUpload.push({ fieldId, file: fileData[fieldId] });
            }

            const { storage } = initializeFirebase();
            const fileUrls = await Promise.all(
                filesToUpload.map(async ({ fieldId, file }) => {
                    const filePath = `submissions/${user.uid}/${courseId}/${templateId}/${fieldId}-${file.name}`;
                    const fileRef = ref(storage, filePath);
                    const uploadTask = uploadBytesResumable(fileRef, file);
                    await uploadTask;
                    const url = await getDownloadURL(uploadTask.snapshot.ref);
                    return { fieldId, url };
                })
            );

            fileUrls.forEach(({ fieldId, url }) => {
                answersToSubmit[fieldId] = url;
            });
            
            const submissionId = await createSubmission({
                userId: user.uid,
                courseId: courseId,
                templateId: template.id,
                answers: answersToSubmit,
                triggerType: triggerType as any,
            });

            const { firestore } = initializeFirebase();
            await addDoc(collection(firestore, 'submissionNotifications'), {
                submissionPath: `courses/${courseId}/submissions/${submissionId}`,
                createdAt: serverTimestamp(),
            });

            toast({ title: "Thành công", description: "Bài nộp của bạn đã được gửi." });
            
            if(triggerType === 'before-enroll') {
                await checkAndEnrollUserAfterSubmission(user.uid, courseId);
            }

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
    
    if (submissionStatus && ['pending', 'approved', 'auto-passed'].includes(submissionStatus)) {
        const getStatusBadge = () => {
            switch (submissionStatus) {
                case 'pending': return <Badge variant="secondary"><Clock className="mr-2 h-4 w-4" />{t('status_pending_approval')}</Badge>;
                case 'approved':
                case 'auto-passed': return <Badge><CheckCircle className="mr-2 h-4 w-4" />{t('status_approved')}</Badge>;
                default: return null;
            }
        };

        return (
            <Card>
                 <CardHeader>
                    <Button variant="ghost" onClick={() => router.back()} className="absolute top-4 left-4 h-auto p-1">
                        <ArrowLeft className="mr-2 h-4 w-4" /> {t('go_back')}
                    </Button>
                    <CardTitle className="pt-12 text-center">{getDisplayValue(template.title)}</CardTitle>
                    <CardDescription className="text-center">Trạng thái bài nộp của bạn.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="flex flex-col items-center justify-center space-y-3 rounded-lg border bg-muted p-6">
                        <p className="text-sm font-medium">Trạng thái hiện tại:</p>
                        {getStatusBadge()}
                        <p className="text-xs text-muted-foreground text-center">
                            Bài nộp của bạn đã được ghi nhận và đang chờ giáo viên xem xét hoặc đã được duyệt.
                        </p>
                    </div>
                    
                    <div>
                        <h4 className="font-semibold mb-2">Các câu trả lời đã nộp:</h4>
                         <div className="space-y-4 rounded-md border p-4">
                            {Object.entries(previousAnswers).map(([fieldId, answer]) => {
                                const fieldDef = [...(template.fields || []), ...(template.fieldGroups || []).flatMap(g => g.fields)].find(f => f.id === fieldId);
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
                    </div>
                </CardContent>
            </Card>
        )
    }

    if (submissionStatus === 'rejected' && !isRetrying) {
         return (
            <Card>
                 <CardHeader>
                    <Button variant="ghost" onClick={() => router.back()} className="absolute top-4 left-4 h-auto p-1">
                        <ArrowLeft className="mr-2 h-4 w-4" /> {t('go_back')}
                    </Button>
                    <CardTitle className="pt-12 text-center">{getDisplayValue(template.title)}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center space-y-4 text-center p-8">
                    <XCircle className="w-16 h-16 text-destructive mb-2" />
                    <h3 className="text-xl font-semibold">Bài nộp bị từ chối</h3>
                    <p className="text-muted-foreground">Rất tiếc, bài nộp trước đó của bạn chưa đạt yêu cầu. Vui lòng xem lại và thử lại.</p>
                    <Button onClick={() => setIsRetrying(true)}>
                        {t('retry')}
                    </Button>
                </CardContent>
            </Card>
        )
    }
    
    const renderField = (field: SubmissionTemplateField) => {
        const label = getDisplayValue(field.label);
        const value = formData[field.id] || '';
        const prevFileUrl = previousAnswers[field.id] || null;

        return (
            <div key={field.id} className="space-y-2">
                <Label htmlFor={field.id} className={`font-medium ${field.required ? "after:content-['*'] after:ml-0.5 after:text-red-500" : ""}`}>{label}</Label>
                {field.type === 'textarea' ? (
                    <Textarea id={field.id} value={value} onChange={(e) => handleInputChange(field.id, e.target.value)} />
                ) : field.type === 'file' ? (
                    <div>
                        <Input id={field.id} type="file" onChange={(e) => handleFileChange(field.id, e.target.files?.[0] || null)} />
                        {fileData[field.id] && <p className="mt-2 text-sm text-green-600">Đã chọn file mới: {fileData[field.id].name}</p>}
                        {!fileData[field.id] && prevFileUrl && (
                             <div className="mt-2 text-sm text-muted-foreground">
                                <p>Tệp đã nộp: 
                                    <a href={prevFileUrl} target="_blank" rel="noopener noreferrer" className="ml-1 text-primary hover:underline">{decodeURIComponent(prevFileUrl.split('%2F').pop()?.split('?')[0] || '')}</a>
                                </p>
                            </div>
                        )}
                    </div>
                ) : field.type === 'radio' ? (
                     <RadioGroup onValueChange={(val) => handleInputChange(field.id, val)} value={value} className="space-y-2">
                        {(field.options || []).map(option => (
                             <div key={option.id} className="flex items-center space-x-2">
                                <RadioGroupItem value={getDisplayValue(option.text)} id={`${field.id}-${option.id}`} />
                                <Label htmlFor={`${field.id}-${option.id}`}>{getDisplayValue(option.text)}</Label>
                            </div>
                        ))}
                    </RadioGroup>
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
                        {submissionStatus === 'rejected' ? "Nộp lại bài" : (Object.keys(previousAnswers).length > 0 ? "Cập nhật bài nộp" : "Nộp bài")}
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
