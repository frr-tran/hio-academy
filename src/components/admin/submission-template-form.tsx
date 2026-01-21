
'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Loader2, PlusCircle, Trash2, GripVertical, FileText, Calendar, Phone, Mail, TextCursor, ArrowUp, ArrowDown, ListChecks, Sparkles, Settings2, Eye, EyeOff } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { createSubmissionTemplate, updateSubmissionTemplate, SubmissionTemplate, UpdateSubmissionTemplateData, CreateSubmissionTemplateData } from '@/firebase/submissions';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Separator } from '../ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from '../ui/textarea';
import { Switch } from '../ui/switch';
import { Select, SelectContent, SelectTrigger, SelectValue, SelectItem } from '@/components/ui/select';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { v4 as uuidv4 } from 'uuid';
import { Card, CardContent } from '../ui/card';
import { Label } from '../ui/label';
import { getCourseById } from '@/firebase/courses';
import type { Module } from '@/firebase/courses';
import { translateText } from '@/ai/flows/translate-text-flow';

const requiredBilingualSchema = z.object({
  vi: z.string().optional(),
  en: z.string().optional(),
}).refine(data => (data.vi && data.vi.trim() !== '') || (data.en && data.en.trim() !== ''), {
    message: "Phải có ít nhất một ngôn ngữ được điền.",
    path: ["vi"],
});

const optionalBilingualSchema = z.object({
  vi: z.string().optional(),
  en: z.string().optional(),
});


const optionSchema = z.object({
  id: z.string(),
  text: requiredBilingualSchema,
});

const evaluationFieldSchema = z.object({
  type: z.enum(['text', 'radio']).default('text'),
  criteria: optionalBilingualSchema.optional(),
  options: z.array(optionSchema).optional(),
});


const fieldSchema = z.object({
    id: z.string(),
    label: requiredBilingualSchema,
    type: z.enum(['text', 'textarea', 'file', 'date', 'tel', 'email', 'radio']),
    required: z.boolean().default(false),
    options: z.array(optionSchema).optional(),
    note: optionalBilingualSchema.optional(),
    evaluation: evaluationFieldSchema.optional(),
});

const fieldGroupSchema = z.object({
    id: z.string(),
    title: requiredBilingualSchema,
    fields: z.array(fieldSchema).min(1, 'template_form_error_fields_in_group_min'),
    summary: fieldSchema.optional(),
});

const templateFormSchema = z.object({
  title: requiredBilingualSchema,
  description: optionalBilingualSchema,
  type: z.enum(['normal', 'evaluation']).default('normal'),
  fields: z.array(fieldSchema).optional(),
  fieldGroups: z.array(fieldGroupSchema).optional(),
  approvalType: z.enum(['manual', 'auto']).optional(),
  autoApprovalCriteria: z.object({
    type: z.enum(['on-submit', 'score']).default('on-submit'),
    minPercentage: z.coerce.number().min(0).max(100).optional(),
  }).optional(),
}).refine(data => (data.fields?.length || 0) + (data.fieldGroups?.length || 0) > 0, {
    message: 'template_form_error_fields',
    path: ['fields'],
});

type TemplateFormValues = z.infer<typeof templateFormSchema>;

interface SubmissionTemplateFormProps {
    template?: SubmissionTemplate;
}

const getBilingualDefault = (field: any): { vi: string; en: string } => {
    if (typeof field === 'object' && field !== null) {
        return { vi: field.vi || '', en: field.en || '' };
    }
    if (typeof field === 'string') {
        return { vi: field, en: field };
    }
    return { vi: '', en: '' };
};

const createDefaultOption = (): z.infer<typeof optionSchema> => ({
    id: uuidv4(),
    text: { vi: '', en: '' },
});

const createDefaultField = (): z.infer<typeof fieldSchema> => ({
    id: uuidv4(),
    label: { vi: '', en: '' },
    type: 'text',
    required: false,
    options: [],
    note: { vi: '', en: '' },
});

const createDefaultGroup = (): z.infer<typeof fieldGroupSchema> => ({
    id: uuidv4(),
    title: { vi: '', en: '' },
    fields: [createDefaultField()],
});

function findUndefined(obj: any, path = ''): string | null {
    if (obj === undefined) {
      return path;
    }
    if (obj && typeof obj === 'object' && !(obj instanceof Date) && !(obj instanceof File)) {
      for (const key in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, key)) {
          const newPath = path ? `${path}.${key}` : key;
          const result = findUndefined(obj[key], newPath);
          if (result) return result;
        }
      }
    }
    return null;
}
  
function cleanData(data: any) {
    if (Array.isArray(data)) {
        return data.map(cleanData).filter(item => item !== undefined);
    }
    if (data && typeof data === 'object' && !(data instanceof Date) && !(data instanceof File)) {
        const newData: any = {};
        for (const key in data) {
            if (data[key] !== undefined) {
                const cleanedValue = cleanData(data[key]);
                // Special check for summary: if it becomes an empty object after cleaning, remove it
                if (key === 'summary' && cleanedValue && Object.keys(cleanedValue).length === 0) {
                   continue;
                }
                if (cleanedValue !== undefined) {
                    newData[key] = cleanedValue;
                }
            }
        }
        if (Object.keys(newData).length === 0 && !Array.isArray(data)) {
            return undefined;
        }
        return newData;
    }
    return data;
}

const autoTranslateBilingualField = async (field: { vi?: string; en?: string }): Promise<{ vi: string; en: string }> => {
    const viText = field.vi || '';
    const enText = field.en || '';

    if (!viText && !enText) return { vi: '', en: '' };

    if (viText && !enText) {
        try {
            const { translatedText } = await translateText({ textToTranslate: viText, targetLanguage: 'English' });
            return { vi: viText, en: translatedText };
        } catch (e) {
            console.warn(`AI translation from VI to EN failed for: "${viText}"`, e);
            return { vi: viText, en: viText }; // Fallback to source
        }
    }
    if (enText && !viText) {
         try {
            const { translatedText } = await translateText({ textToTranslate: enText, targetLanguage: 'Vietnamese' });
            return { vi: translatedText, en: enText };
        } catch (e) {
            console.warn(`AI translation from EN to VI failed for: "${enText}"`, e);
            return { vi: enText, en: enText }; // Fallback to source
        }
    }
    return { vi: viText, en: enText };
};


export function SubmissionTemplateForm({ template }: SubmissionTemplateFormProps) {
    const { user } = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { t } = useTranslation();
    const [isLoading, setIsLoading] = useState(false);
    const [creationMode, setCreationMode] = useState<'manual' | 'auto'>('manual');
    const [isAiLoading, setIsAiLoading] = useState(false);
    const [autoCreateCourseId, setAutoCreateCourseId] = useState('');
    const [debugLog, setDebugLog] = useState<string[]>([]);
    const [autoCreateNumQuestions, setAutoCreateNumQuestions] = useState(5);
    const [autoCreateQuestionType, setAutoCreateQuestionType] = useState<'mixed' | 'selection'>('mixed');

    const form = useForm<TemplateFormValues>({
        resolver: zodResolver(templateFormSchema),
        defaultValues: template ? {
            title: getBilingualDefault(template.title),
            description: getBilingualDefault(template.description),
            type: template.type || 'normal',
            fields: template.fields?.map(f => {
                const evalData = f.evaluation;
                let newEval: any = { type: 'text', criteria: { vi: '', en: '' }, options: [] };
                if (typeof evalData === 'object' && evalData !== null) {
                    if ('type' in evalData) { // New structure
                        newEval = { ...evalData, criteria: getBilingualDefault((evalData as any).criteria), options: (evalData as any).options?.map((o: any) => ({...o, id: o.id || uuidv4()})) || [] };
                    } else { // Old bilingualSchema structure
                        newEval.criteria = getBilingualDefault(evalData);
                    }
                }
                return { ...f, id: f.id || uuidv4(), label: getBilingualDefault(f.label), options: f.options?.map(o => ({...o, id: o.id || uuidv4()})), note: getBilingualDefault(f.note), evaluation: newEval };
            }) || [],
            fieldGroups: template.fieldGroups?.map(g => {
                const summaryEvalData = g.summary?.evaluation;
                let newSummaryEval: any = undefined;
                 if (typeof summaryEvalData === 'object' && summaryEvalData !== null) {
                    if ('type' in summaryEvalData) {
                        newSummaryEval = { ...summaryEvalData, criteria: getBilingualDefault((summaryEvalData as any).criteria), options: (summaryEvalData as any).options?.map((o: any) => ({...o, id: o.id || uuidv4()})) || [] };
                    } else {
                        newSummaryEval = { type: 'text', criteria: getBilingualDefault(summaryEvalData) };
                    }
                }

                return {
                    ...g,
                    id: g.id || uuidv4(),
                    title: getBilingualDefault(g.title),
                    fields: g.fields.map(f => {
                         const evalData = f.evaluation;
                        let newEval: any = { type: 'text', criteria: { vi: '', en: '' }, options: [] };
                        if (typeof evalData === 'object' && evalData !== null) {
                           if ('type' in evalData) {
                               newEval = { ...evalData, criteria: getBilingualDefault((evalData as any).criteria), options: (evalData as any).options?.map((o: any) => ({...o, id: o.id || uuidv4()})) || [] };
                           } else {
                               newEval.criteria = getBilingualDefault(evalData);
                           }
                        }
                        return {...f, id: f.id || uuidv4(), label: getBilingualDefault(f.label), options: f.options?.map(o => ({...o, id: o.id || uuidv4()})), note: getBilingualDefault(f.note), evaluation: newEval };
                    }),
                    summary: g.summary ? {...g.summary, id: g.summary.id || uuidv4(), label: getBilingualDefault(g.summary.label), options: g.summary.options?.map(o => ({...o, id: o.id || uuidv4()})), note: getBilingualDefault(g.summary.note), evaluation: newSummaryEval } : undefined,
                }
            }) || [],
            approvalType: template.approvalType || 'manual',
            autoApprovalCriteria: template.autoApprovalCriteria || { type: 'on-submit' },
        } : {
            title: { vi: '', en: '' },
            description: { vi: '', en: '' },
            type: 'normal',
            fields: [createDefaultField()],
            fieldGroups: [],
            approvalType: 'manual',
            autoApprovalCriteria: { type: 'on-submit' },
        },
    });

    const { fields, append, remove, move } = useFieldArray({
        control: form.control,
        name: "fields"
    });
    
    const { fields: groupFields, append: appendGroup, remove: removeGroup, move: moveGroup } = useFieldArray({
        control: form.control,
        name: "fieldGroups"
    });

    const approvalType = form.watch('approvalType');
    const templateType = form.watch('type');
    
    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
          coordinateGetter: sortableKeyboardCoordinates,
        })
    );
    
    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            const activeId = String(active.id);
            const overId = String(over.id);

            const oldIndexFields = fields.findIndex(f => f.id === activeId);
            const newIndexFields = fields.findIndex(f => f.id === overId);
            const oldIndexGroups = groupFields.findIndex(g => g.id === activeId);
            const newIndexGroups = groupFields.findIndex(g => g.id === overId);

            if (oldIndexFields !== -1 && newIndexFields !== -1) {
                move(oldIndexFields, newIndexFields);
            } else if (oldIndexGroups !== -1 && newIndexGroups !== -1) {
                moveGroup(oldIndexGroups, newIndexGroups);
            }
        }
    }

    const getCourseContentForAI = async (courseId: string, addLog: (msg: string) => void) => {
        addLog(`Fetching course content for ID: ${courseId}`);
        const course = await getCourseById(courseId);
        if (!course) {
          throw new Error(`Course with ID ${courseId} not found.`);
        }
        addLog(`Course found: "${(course.title as any).vi || course.title}"`);
      
        const content = { vi: '', en: '' };
        (course.modules || []).forEach((module: Module) => {
          const moduleTitle = getBilingualDefault(module.title);
          let moduleContent = { vi: '', en: '' };
      
          if (module.transcript) {
            moduleContent = getBilingualDefault(module.transcript);
          } else if (module.type === 'text' && module.content) {
            moduleContent = getBilingualDefault(module.content);
          }
      
          if (moduleContent.vi) content.vi += `Tiêu đề bài học: ${moduleTitle.vi}\nNội dung:\n${moduleContent.vi}\n\n---\n\n`;
          if (moduleContent.en) content.en += `Lesson Title: ${moduleTitle.en}\nContent:\n${moduleContent.en}\n\n---\n\n`;
        });
        addLog(`Extracted content. VI length: ${content.vi.length}, EN length: ${content.en.length}`);
        return content;
      };

    const handleGenerateFromCourse = async () => {
        if (!autoCreateCourseId) {
            toast({ variant: 'destructive', title: "Lỗi", description: "Vui lòng nhập ID khóa học." });
            return;
        }
        setIsAiLoading(true);
        setDebugLog([]);

        const addLog = (message: string) => setDebugLog(prev => [...prev, message]);

        try {
            addLog('Starting process...');
            const courseContent = await getCourseContentForAI(autoCreateCourseId, addLog);

            if (!courseContent.vi && !courseContent.en) {
                throw new Error("Course content is empty or could not be extracted.");
            }
            
            addLog('Sending request to API...');
            const response = await fetch('/api/ai/generate-form-fields', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    courseContent, 
                    numFields: autoCreateNumQuestions,
                    questionTypes: autoCreateQuestionType,
                }),
            });
    
            if (!response.body) {
                throw new Error("Response body is null.");
            }
    
            const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
            let finalResult: any = null;
    
            while (true) {
                const { value, done } = await reader.read();
                if (done) {
                    addLog('Stream finished.');
                    break;
                }
    
                const lines = value.split('\n\n');
                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const jsonString = line.substring(6);
                        if(jsonString.trim()){
                            const data = JSON.parse(jsonString);
                            if (data.type === 'debug') {
                                addLog(data.message);
                            } else if (data.type === 'result') {
                                finalResult = data.payload;
                                addLog('Received final result.');
                            } else if (data.type === 'error') {
                                throw new Error(data.message);
                            }
                        }
                    }
                }
            }

            if (finalResult && finalResult.fields && finalResult.fields.length > 0) {
                form.setValue('fields', finalResult.fields);
                toast({ title: "Thành công!", description: `Đã tạo ${finalResult.fields.length} trường từ nội dung khóa học.` });
            } else {
                throw new Error("AI không thể tạo trường nào hoặc không có kết quả trả về.");
            }
    
        } catch (error: any) {
            console.error("AI Generation Error:", error);
            addLog(`Error: ${error.message}`);
            toast({ variant: "destructive", title: "Tạo tự động thất bại", description: error.message });
        } finally {
            setIsAiLoading(false);
        }
    };


    async function onSubmit(values: TemplateFormValues) {
        if (!user) {
            toast({ variant: 'destructive', title: t('error'), description: t('must_login')});
            return;
        }
        setIsLoading(true);

        try {
            toast({ description: "Đang tự động dịch các trường..." });
            const translatedTitle = await autoTranslateBilingualField(values.title);
            const translatedDescription = await autoTranslateBilingualField(values.description || {});

            const translatedFields = values.fields ? await Promise.all(
                values.fields.map(async (field) => {
                    const translatedLabel = await autoTranslateBilingualField(field.label);
                    const translatedNote = await autoTranslateBilingualField(field.note || {});
                    const translatedOptions = field.options ? await Promise.all(
                        field.options.map(async opt => ({ ...opt, text: await autoTranslateBilingualField(opt.text) }))
                    ) : undefined;
                    
                    let translatedEvaluation: typeof field.evaluation | undefined = undefined;
                    if (field.evaluation) {
                        const translatedCriteria = await autoTranslateBilingualField(field.evaluation.criteria || {});
                        const translatedEvalOptions = field.evaluation.options ? await Promise.all(
                            field.evaluation.options.map(async opt => ({ ...opt, text: await autoTranslateBilingualField(opt.text) }))
                        ) : undefined;
                        translatedEvaluation = { ...field.evaluation, criteria: translatedCriteria, options: translatedEvalOptions };
                    }

                    return { ...field, label: translatedLabel, note: translatedNote, options: translatedOptions, evaluation: translatedEvaluation };
                })
            ) : undefined;
            
            const translatedFieldGroups = values.fieldGroups ? await Promise.all(
                values.fieldGroups.map(async (group) => {
                    const translatedGroupTitle = await autoTranslateBilingualField(group.title);
                    
                    const translatedGroupFields = await Promise.all(
                        group.fields.map(async (field) => {
                            const translatedLabel = await autoTranslateBilingualField(field.label);
                            const translatedNote = await autoTranslateBilingualField(field.note || {});
                            const translatedOptions = field.options ? await Promise.all(
                                field.options.map(async opt => ({ ...opt, text: await autoTranslateBilingualField(opt.text) }))
                            ) : undefined;
                            
                            let translatedEvaluation: typeof field.evaluation | undefined = undefined;
                            if (field.evaluation) {
                                const translatedCriteria = await autoTranslateBilingualField(field.evaluation.criteria || {});
                                const translatedEvalOptions = field.evaluation.options ? await Promise.all(
                                    field.evaluation.options.map(async opt => ({ ...opt, text: await autoTranslateBilingualField(opt.text) }))
                                ) : undefined;
                                translatedEvaluation = { ...field.evaluation, criteria: translatedCriteria, options: translatedEvalOptions };
                            }

                            return { ...field, label: translatedLabel, note: translatedNote, options: translatedOptions, evaluation: translatedEvaluation };
                        })
                    );

                    let translatedSummary: typeof group.summary | undefined = undefined;
                    if (group.summary) {
                        const translatedLabel = await autoTranslateBilingualField(group.summary.label);
                        const translatedNote = await autoTranslateBilingualField(group.summary.note || {});
                        
                        let translatedEvaluation: typeof group.summary.evaluation | undefined = undefined;
                        if (group.summary.evaluation) {
                            const translatedCriteria = await autoTranslateBilingualField(group.summary.evaluation.criteria || {});
                             const translatedEvalOptions = group.summary.evaluation.options ? await Promise.all(
                                group.summary.evaluation.options.map(async opt => ({ ...opt, text: await autoTranslateBilingualField(opt.text) }))
                            ) : undefined;
                            translatedEvaluation = { ...group.summary.evaluation, criteria: translatedCriteria, options: translatedEvalOptions };
                        }
                        
                        translatedSummary = { ...group.summary, label: translatedLabel, note: translatedNote, evaluation: translatedEvaluation };
                    }

                    return { ...group, title: translatedGroupTitle, fields: translatedGroupFields, summary: translatedSummary };
                })
            ) : undefined;

            const valuesWithTranslations: TemplateFormValues = {
                ...values,
                title: translatedTitle,
                description: translatedDescription,
                fields: translatedFields,
                fieldGroups: translatedFieldGroups,
            };

            const cleanedValues = cleanData(valuesWithTranslations);
            
            console.log("Submitting cleaned data:", cleanedValues);
            const undefinedFieldPath = findUndefined(cleanedValues);
            if (undefinedFieldPath) {
                console.error('Found undefined value in submission data at path:', undefinedFieldPath, 'Full data object:', cleanedValues);
                toast({
                    variant: 'destructive',
                    title: 'Lỗi Dữ liệu Không hợp lệ',
                    description: `Một trường có giá trị không hợp lệ tại: ${undefinedFieldPath}. Vui lòng kiểm tra console để biết chi tiết.`,
                    duration: 10000,
                });
                setIsLoading(false);
                return;
            }
            
            const dataToSave: Partial<TemplateFormValues> = { ...cleanedValues };

            if (dataToSave.type === 'evaluation') {
                dataToSave.approvalType = 'manual';
                delete dataToSave.autoApprovalCriteria;
            } else if (dataToSave.approvalType !== 'auto') {
                delete dataToSave.autoApprovalCriteria;
            }


            if (template) {
                await updateSubmissionTemplate(template.id, dataToSave as UpdateSubmissionTemplateData);
                toast({ title: t('template_save_success'), description: "Mẫu đã được cập nhật." });
            } else {
                await createSubmissionTemplate({ ...dataToSave, createdBy: user.uid } as CreateSubmissionTemplateData);
                toast({ title: t('template_save_success'), description: "Mẫu mới đã được tạo." });
            }
            router.push('/admin/submission-templates');
            router.refresh();
        } catch(error) {
            console.error("Lỗi lưu mẫu bài nộp:", error);
            toast({
                variant: "destructive",
                title: t('template_save_fail'),
                description: t('unexpected_error_try_again')
            });
        } finally {
            setIsLoading(false);
        }
    }
    
    const onInvalid = (errors: any) => {
        console.error("Validation errors:", errors);
        toast({
            variant: "destructive",
            title: "Lỗi xác thực",
            description: "Một số trường bắt buộc đang bị thiếu. Vui lòng kiểm tra console để biết chi tiết.",
        });
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="space-y-8">
                <Tabs defaultValue="vi" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                    </TabsList>
                    <TabsContent value="vi" className="mt-4 space-y-4">
                        <FormField control={form.control} name="title.vi" render={({ field }) => (<FormItem><FormLabel>{t('template_form_title_label')} (VI)</FormLabel><FormControl><Input placeholder={t('template_form_title_placeholder')} {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="description.vi" render={({ field }) => (<FormItem><FormLabel>{t('template_form_desc_label')} (VI)</FormLabel><FormControl><Textarea placeholder={t('template_form_desc_placeholder')} {...field} /></FormControl><FormMessage /></FormItem>)} />
                    </TabsContent>
                    <TabsContent value="en" className="mt-4 space-y-4">
                        <FormField control={form.control} name="title.en" render={({ field }) => (<FormItem><FormLabel>Template Title (EN)</FormLabel><FormControl><Input placeholder="e.g., Final Project Report" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="description.en" render={({ field }) => (<FormItem><FormLabel>Description (EN)</FormLabel><FormControl><Textarea placeholder="Explain the purpose of this submission." {...field} /></FormControl><FormMessage /></FormItem>)} />
                    </TabsContent>
                </Tabs>
                 <FormMessage>{form.formState.errors.title?.root?.message}</FormMessage>

                 <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                        <FormItem className="space-y-3">
                            <FormLabel>{t('template_form_type_label')}</FormLabel>
                            <FormControl>
                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex space-x-4">
                                    <FormItem className="flex items-center space-x-3 space-y-0">
                                        <FormControl><RadioGroupItem value="normal" /></FormControl>
                                        <FormLabel className="font-normal">{t('template_type_normal')}</FormLabel>
                                    </FormItem>
                                    <FormItem className="flex items-center space-x-3 space-y-0">
                                        <FormControl><RadioGroupItem value="evaluation" /></FormControl>
                                        <FormLabel className="font-normal">{t('template_type_evaluation')}</FormLabel>
                                    </FormItem>
                                </RadioGroup>
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                 
                {templateType !== 'evaluation' && (
                    <>
                        <Separator />
                        <FormItem>
                            <FormLabel>Loại tạo</FormLabel>
                            <FormControl>
                                <RadioGroup onValueChange={(v) => setCreationMode(v as 'manual' | 'auto')} defaultValue={creationMode} className="flex space-x-4">
                                    <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="manual" /></FormControl><FormLabel className="font-normal">Tạo thủ công</FormLabel></FormItem>
                                    <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="auto" /></FormControl><FormLabel className="font-normal">Tạo tự động từ khóa học</FormLabel></FormItem>
                                </RadioGroup>
                            </FormControl>
                        </FormItem>

                        {creationMode === 'auto' && (
                            <Card className="bg-muted/30">
                                <CardContent className="p-4 space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <FormItem>
                                            <Label htmlFor="course-id-input">ID Khóa học</Label>
                                            <Input id="course-id-input" value={autoCreateCourseId} onChange={(e) => setAutoCreateCourseId(e.target.value)} placeholder="Dán ID khóa học vào đây..."/>
                                        </FormItem>
                                        <FormItem>
                                            <Label htmlFor="num-questions">Số lượng câu hỏi</Label>
                                            <Input id="num-questions" type="number" value={autoCreateNumQuestions} onChange={(e) => setAutoCreateNumQuestions(Number(e.target.value))} min="1" max="10"/>
                                        </FormItem>
                                    </div>
                                    <FormItem>
                                        <Label>Loại câu hỏi</Label>
                                        <RadioGroup onValueChange={(v) => setAutoCreateQuestionType(v as 'mixed' | 'selection')} defaultValue={autoCreateQuestionType} className="flex space-x-4 pt-2">
                                            <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="mixed" /></FormControl><FormLabel className="font-normal">Hỗn hợp</FormLabel></FormItem>
                                            <FormItem className="flex items-center space-x-2"><FormControl><RadioGroupItem value="selection" /></FormControl><FormLabel className="font-normal">Chỉ lựa chọn</FormLabel></FormItem>
                                        </RadioGroup>
                                    </FormItem>
                                    
                                    <Button type="button" onClick={handleGenerateFromCourse} disabled={isAiLoading}>
                                        {isAiLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Sparkles className="mr-2 h-4 w-4" />}
                                        Tạo trường bằng AI
                                    </Button>
                                    {debugLog.length > 0 && (
                                        <div className="mt-4 p-4 bg-black text-white rounded-md max-h-60 overflow-y-auto">
                                            <p className="font-semibold text-sm mb-2">Debug Console:</p>
                                            <pre className="text-xs whitespace-pre-wrap">
                                                {debugLog.join('\n')}
                                            </pre>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        )}
                        <Separator />
                        <FormField
                            control={form.control}
                            name="approvalType"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                <FormLabel>{t('template_form_approval_type_label')}</FormLabel>
                                <FormControl>
                                    <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex space-x-4">
                                        <FormItem className="flex items-center space-x-3 space-y-0"><FormControl><RadioGroupItem value="manual" /></FormControl><FormLabel className="font-normal">{t('template_form_approval_manual')}</FormLabel></FormItem>
                                        <FormItem className="flex items-center space-x-3 space-y-0"><FormControl><RadioGroupItem value="auto" /></FormControl><FormLabel className="font-normal">{t('template_form_approval_auto')}</FormLabel></FormItem>
                                    </RadioGroup>
                                </FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                        {approvalType === 'auto' && (
                            <FormField
                                control={form.control}
                                name="autoApprovalCriteria.type"
                                render={({ field }) => (
                                    <FormItem className="space-y-3">
                                    <FormLabel>Điều kiện tự động duyệt</FormLabel>
                                    <FormControl>
                                        <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex space-x-4">
                                            <FormItem className="flex items-center space-x-3 space-y-0"><FormControl><RadioGroupItem value="on-submit" /></FormControl><FormLabel className="font-normal">Duyệt ngay khi nộp</FormLabel></FormItem>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}
                            />
                        )}
                    </>
                )}
                
                <Separator />
                
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <div>
                        <h3 className="text-lg font-medium">{t('template_form_fields_title')}</h3>
                        <p className="text-sm text-muted-foreground">{t('template_form_fields_desc')}</p>
                    </div>
                    
                    <SortableContext items={fields.map(f => f.id)} strategy={verticalListSortingStrategy}>
                        <div className="space-y-4">
                            {fields.map((item, index) => <FieldEditor key={item.id} form={form} fieldIndex={index} remove={remove} move={move} totalFields={fields.length} />)}
                        </div>
                    </SortableContext>

                    <Separator />

                     <div>
                        <h3 className="text-lg font-medium">{t('template_form_field_groups_title')}</h3>
                        <p className="text-sm text-muted-foreground">{t('template_form_field_groups_desc')}</p>
                    </div>

                    <SortableContext items={groupFields.map(g => g.id)} strategy={verticalListSortingStrategy}>
                        <div className="space-y-4">
                            {groupFields.map((group, index) => <FieldGroupEditor key={group.id} form={form} groupIndex={index} removeGroup={removeGroup} moveGroup={moveGroup} totalGroups={groupFields.length} />)}
                        </div>
                    </SortableContext>
                </DndContext>

                <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => append(createDefaultField())}><PlusCircle className="mr-2 h-4 w-4 animate-spin" />{t('template_form_add_field')}</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => appendGroup(createDefaultGroup())}><PlusCircle className="mr-2 h-4 w-4 animate-spin" />{t('template_form_add_group')}</Button>
                </div>
                 <FormMessage>{form.formState.errors.fields?.root?.message && t(form.formState.errors.fields.root.message as any)}</FormMessage>
                
                <div className="flex items-center gap-4">
                    <Button type="submit" disabled={isLoading}>{isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{template ? t('template_form_update_button') : t('template_form_save_button')}</Button>
                    <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isLoading}>{t('cancel')}</Button>
                </div>
            </form>
        </Form>
    );
}

function FieldEditor({ form, fieldIndex, remove, move, totalFields, groupIndex }: { form: any, fieldIndex: number, remove: (index: number) => void, move: (from: number, to: number) => void, totalFields: number, groupIndex?: number }) {
    const { t } = useTranslation();
    const basePath = groupIndex !== undefined ? `fieldGroups.${groupIndex}.fields.${fieldIndex}` : `fields.${fieldIndex}`;
    const fieldId = form.getValues(basePath).id;
    const fieldType = form.watch(`${basePath}.type`);
    const isRequired = form.watch(`${basePath}.required`);
    const [showNote, setShowNote] = useState(!!form.getValues(`${basePath}.note.vi`) || !!form.getValues(`${basePath}.note.en`));
    const [showEvaluation, setShowEvaluation] = useState(!!form.getValues(`${basePath}.evaluation`));

    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({id: fieldId});
    const style = { transform: transform ? CSS.Transform.toString(transform) : undefined, transition };

    return (
        <div ref={setNodeRef} style={style} className="p-4 border rounded-lg bg-background space-y-4 relative">
             <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div {...listeners} {...attributes} className="cursor-grab p-2 -ml-2">
                        <GripVertical className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <span className="text-sm font-semibold">Trường #{fieldIndex + 1}</span>
                </div>
                <div className="flex items-center gap-0.5">
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => move(fieldIndex, fieldIndex - 1)} disabled={fieldIndex === 0}><ArrowUp className="h-4 w-4" /></Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => move(fieldIndex, fieldIndex + 1)} disabled={fieldIndex === totalFields - 1}><ArrowDown className="h-4 w-4" /></Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(fieldIndex)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
            </div>
            
            <FormField control={form.control} name={`${basePath}.type`} render={({ field }) => (
                <FormItem>
                    <FormLabel>Loại trường</FormLabel>
                    <Select onValueChange={(value) => {
                        field.onChange(value);
                        if (value !== 'radio') {
                             form.setValue(`${basePath}.options`, []);
                        } else if (form.getValues(`${basePath}.options`)?.length === 0) {
                            form.setValue(`${basePath}.options`, [createDefaultOption()]);
                        }
                    }} defaultValue={field.value}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                            <SelectItem value="text"><TextCursor className="inline-block mr-2 h-4 w-4" />Văn bản ngắn</SelectItem>
                            <SelectItem value="textarea"><FileText className="inline-block mr-2 h-4 w-4" />Văn bản dài</SelectItem>
                            <SelectItem value="file"><FileText className="inline-block mr-2 h-4 w-4" />Tải file</SelectItem>
                            <SelectItem value="date"><Calendar className="inline-block mr-2 h-4 w-4" />Ngày sinh</SelectItem>
                            <SelectItem value="tel"><Phone className="inline-block mr-2 h-4 w-4" />Số điện thoại</SelectItem>
                            <SelectItem value="email"><Mail className="inline-block mr-2 h-4 w-4" />Email</SelectItem>
                            <SelectItem value="radio"><ListChecks className="inline-block mr-2 h-4 w-4" />Lựa chọn đơn</SelectItem>
                        </SelectContent>
                    </Select>
                    <FormMessage />
                </FormItem>
            )}/>
            <Tabs defaultValue="vi" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="vi">Nhãn (VI)</TabsTrigger>
                    <TabsTrigger value="en">Label (EN)</TabsTrigger>
                </TabsList>
                <TabsContent value="vi" className="mt-4">
                    <FormField control={form.control} name={`${basePath}.label.vi`} render={({ field }) => (
                        <FormItem>
                            <FormLabel>Nhãn (VI) {isRequired && <span className="text-destructive">*</span>}</FormLabel>
                            <FormControl><Input placeholder="Ví dụ: Họ và tên" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </TabsContent>
                <TabsContent value="en" className="mt-4">
                    <FormField control={form.control} name={`${basePath}.label.en`} render={({ field }) => (
                        <FormItem>
                            <FormLabel>Label (EN) {isRequired && <span className="text-destructive">*</span>}</FormLabel>
                            <FormControl><Input placeholder="e.g., Full Name" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </TabsContent>
            </Tabs>
            <FormMessage>{(form.formState.errors as any)?.[basePath]?.label?.root?.message}</FormMessage>
            
            {fieldType === 'radio' && (
                <OptionsEditor form={form} fieldPath={basePath} />
            )}

            <Separator />

            <div className="space-y-4">
                 <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                    <div className="space-y-0.5">
                        <FormLabel>Thêm Ghi chú</FormLabel>
                        <FormDescription>Thêm gợi ý hoặc hướng dẫn cho trường này.</FormDescription>
                    </div>
                    <FormControl>
                        <Switch
                            checked={showNote}
                            onCheckedChange={(checked) => {
                                setShowNote(checked);
                                if (!checked) {
                                    form.setValue(`${basePath}.note`, { vi: '', en: '' });
                                }
                            }}
                        />
                    </FormControl>
                </FormItem>

                {showNote && (
                    <Tabs defaultValue="vi" className="w-full">
                        <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="vi">Ghi chú (VI)</TabsTrigger>
                            <TabsTrigger value="en">Note (EN)</TabsTrigger>
                        </TabsList>
                        <TabsContent value="vi" className="mt-4">
                            <FormField control={form.control} name={`${basePath}.note.vi`} render={({ field }) => (<FormItem><FormControl><Textarea placeholder="Thêm ghi chú hoặc hướng dẫn cho trường này..." {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </TabsContent>
                        <TabsContent value="en" className="mt-4">
                            <FormField control={form.control} name={`${basePath}.note.en`} render={({ field }) => (<FormItem><FormControl><Textarea placeholder="Add a note or hint for this field..." {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </TabsContent>
                    </Tabs>
                )}
            </div>

            <div className="space-y-4">
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                     <div className="space-y-0.5">
                        <FormLabel>Thêm Đánh giá</FormLabel>
                        <FormDescription>Thêm tiêu chí để giáo viên đánh giá câu trả lời.</FormDescription>
                    </div>
                    <FormControl>
                        <Switch
                            checked={showEvaluation}
                            onCheckedChange={(checked) => {
                                setShowEvaluation(checked);
                                if (!checked) {
                                    form.setValue(`${basePath}.evaluation`, undefined);
                                } else {
                                    form.setValue(`${basePath}.evaluation`, { type: 'text', criteria: { vi: '', en: '' }, options: [] });
                                }
                            }}
                        />
                    </FormControl>
                </FormItem>

                {showEvaluation && (
                    <EvaluationEditor form={form} basePath={`${basePath}.evaluation`} />
                )}
            </div>

            <Separator />
            <FormField control={form.control} name={`${basePath}.required`} render={({ field }) => (<FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-3"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><div><FormLabel>Bắt buộc</FormLabel><FormDescription>Học viên phải điền trường này.</FormDescription></div></FormItem>)} />
        </div>
    );
}

function OptionsEditor({ form, fieldPath }: { form: any, fieldPath: string }) {
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: `${fieldPath}.options`
    });

    return (
        <div className="space-y-3 pt-2">
            <Label>Các lựa chọn</Label>
            {fields.map((item, index) => (
                <div key={item.id} className="p-3 border rounded-md space-y-2 bg-muted/50">
                     <div className="flex justify-end">
                        <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                    <Tabs defaultValue="vi" className="w-full">
                        <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="vi">Lựa chọn (VI)</TabsTrigger>
                            <TabsTrigger value="en">Option (EN)</TabsTrigger>
                        </TabsList>
                        <TabsContent value="vi" className="mt-4">
                             <FormField control={form.control} name={`${fieldPath}.options.${index}.text.vi`} render={({ field }) => (<FormItem><FormControl><Input placeholder={`Lựa chọn ${index + 1}`} {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </TabsContent>
                        <TabsContent value="en" className="mt-4">
                             <FormField control={form.control} name={`${fieldPath}.options.${index}.text.en`} render={({ field }) => (<FormItem><FormControl><Input placeholder={`Option ${index + 1}`} {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </TabsContent>
                    </Tabs>
                </div>
            ))}
             <Button type="button" variant="outline" size="sm" onClick={() => append(createDefaultOption())}><PlusCircle className="mr-2 h-4 w-4" />Thêm lựa chọn</Button>
        </div>
    )
}

function FieldGroupEditor({ form, groupIndex, removeGroup, moveGroup, totalGroups }: { form: any, groupIndex: number, removeGroup: (index: number) => void, moveGroup: (from: number, to: number) => void, totalGroups: number }) {
    const [isCollapsed, setIsCollapsed] = useState(false);
    const groupId = form.getValues(`fieldGroups.${groupIndex}`).id;
    const { fields, append, remove, move } = useFieldArray({
        control: form.control,
        name: `fieldGroups.${groupIndex}.fields`
    });
    
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({id: groupId});
    const style = { transform: transform ? CSS.Transform.toString(transform) : undefined, transition };

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
          coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const summaryFieldPath = `fieldGroups.${groupIndex}.summary`;
    const summaryField = form.watch(summaryFieldPath);
    
    function handleGroupDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            const oldIndex = fields.findIndex(f => f.id === active.id);
            const newIndex = fields.findIndex(f => f.id === over.id);
            if(oldIndex !== -1 && newIndex !== -1) {
                move(oldIndex, newIndex);
            }
        }
    }

    return (
         <div ref={setNodeRef} style={style} className="p-4 border-2 border-dashed rounded-lg space-y-4">
             <div className="flex justify-between items-start">
                <Tabs defaultValue="vi" className="w-full max-w-md">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="vi">Tiêu đề nhóm (VI)</TabsTrigger>
                        <TabsTrigger value="en">Group Title (EN)</TabsTrigger>
                    </TabsList>
                    <TabsContent value="vi" className="mt-4">
                        <FormField control={form.control} name={`fieldGroups.${groupIndex}.title.vi`} render={({ field }) => (<FormItem><FormControl><Input placeholder="Ví dụ: Thông tin cá nhân" {...field} /></FormControl><FormMessage /></FormItem>)} />
                    </TabsContent>
                    <TabsContent value="en" className="mt-4">
                        <FormField control={form.control} name={`fieldGroups.${groupIndex}.title.en`} render={({ field }) => (<FormItem><FormControl><Input placeholder="e.g., Personal Information" {...field} /></FormControl><FormMessage /></FormItem>)} />
                    </TabsContent>
                </Tabs>
                <div className="flex">
                    <div {...listeners} {...attributes} className="cursor-grab p-2"><GripVertical className="h-4 w-4 text-muted-foreground" /></div>
                     <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveGroup(groupIndex, groupIndex - 1)} disabled={groupIndex === 0}><ArrowUp className="h-4 w-4" /></Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveGroup(groupIndex, groupIndex + 1)} disabled={groupIndex === totalGroups - 1}><ArrowDown className="h-4 w-4" /></Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => setIsCollapsed(!isCollapsed)}>
                        {isCollapsed ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeGroup(groupIndex)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
             </div>
             <FormMessage>{(form.formState.errors.fieldGroups as any)?.[groupIndex]?.title?.root?.message}</FormMessage>

             {!isCollapsed && (
                <>
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleGroupDragEnd}>
                        <SortableContext items={fields.map(f => f.id)} strategy={verticalListSortingStrategy}>
                            <div className="pl-4 space-y-4 border-l-2">
                                {fields.map((item, index) => <FieldEditor key={item.id} form={form} fieldIndex={index} remove={remove} move={move} totalFields={fields.length} groupIndex={groupIndex} />)}
                                 <Button type="button" variant="outline" size="sm" onClick={() => append(createDefaultField())}><PlusCircle className="mr-2 h-4 w-4" />Thêm trường vào nhóm</Button>
                            </div>
                        </SortableContext>
                    </DndContext>
                    
                    <div className="pt-4 mt-4 border-t-2 border-dashed">
                        {!summaryField ? (
                            <Button
                                type="button"
                                variant="ghost"
                                className="w-full text-blue-600 hover:text-blue-700"
                                onClick={() => form.setValue(summaryFieldPath, createDefaultField(), { shouldValidate: true })}
                            >
                                <PlusCircle className="mr-2 h-4 w-4" />
                                Thêm trường tổng kết cho Mục này
                            </Button>
                        ) : (
                            <div className="space-y-4">
                                <div className="flex justify-between items-center">
                                    <h4 className="font-semibold text-md">Trường Tổng kết Mục</h4>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8"
                                        onClick={() => form.setValue(summaryFieldPath, undefined)}
                                    >
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                </div>
                                <SummaryFieldEditor form={form} groupIndex={groupIndex} />
                            </div>
                        )}
                    </div>
                </>
             )}
         </div>
    );
}

function SummaryFieldEditor({ form, groupIndex }: { form: any; groupIndex: number }) {
    const basePath = `fieldGroups.${groupIndex}.summary`;
    const isRequired = form.watch(`${basePath}.required`);
    const [showNote, setShowNote] = useState(!!form.getValues(`${basePath}.note.vi`) || !!form.getValues(`${basePath}.note.en`));
    const [showEvaluation, setShowEvaluation] = useState(!!form.getValues(`${basePath}.evaluation`));
  
    return (
      <div className="p-4 border rounded-lg bg-background/50 space-y-4">
        <Tabs defaultValue="vi" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="vi">Nhãn (VI)</TabsTrigger>
            <TabsTrigger value="en">Label (EN)</TabsTrigger>
          </TabsList>
          <TabsContent value="vi" className="mt-4">
            <FormField
              control={form.control}
              name={`${basePath}.label.vi`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nhãn tổng kết (VI) {isRequired && <span className="text-destructive">*</span>}</FormLabel>
                  <FormControl>
                    <Input placeholder="Ví dụ: Tổng kết mục 1" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </TabsContent>
          <TabsContent value="en" className="mt-4">
            <FormField
              control={form.control}
              name={`${basePath}.label.en`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Summary Label (EN) {isRequired && <span className="text-destructive">*</span>}</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Section 1 Summary" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </TabsContent>
        </Tabs>
        <FormMessage>{(form.formState.errors as any)?.fieldGroups?.[groupIndex]?.summary?.label?.root?.message}</FormMessage>
        
        <Separator/>

        <div className="space-y-4">
             <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                    <FormLabel>Thêm Ghi chú</FormLabel>
                </div>
                <FormControl>
                    <Switch
                        checked={showNote}
                        onCheckedChange={(checked) => {
                            setShowNote(checked);
                            if (!checked) {
                                form.setValue(`${basePath}.note`, { vi: '', en: '' });
                            }
                        }}
                    />
                </FormControl>
            </FormItem>

            {showNote && (
                <Tabs defaultValue="vi" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="vi">Ghi chú (VI)</TabsTrigger>
                        <TabsTrigger value="en">Note (EN)</TabsTrigger>
                    </TabsList>
                    <TabsContent value="vi" className="mt-4">
                        <FormField control={form.control} name={`${basePath}.note.vi`} render={({ field }) => (<FormItem><FormControl><Textarea placeholder="Thêm ghi chú hoặc hướng dẫn cho trường tổng kết..." {...field} /></FormControl><FormMessage /></FormItem>)} />
                    </TabsContent>
                    <TabsContent value="en" className="mt-4">
                        <FormField control={form.control} name={`${basePath}.note.en`} render={({ field }) => (<FormItem><FormControl><Textarea placeholder="Add a note or hint for this summary field..." {...field} /></FormControl><FormMessage /></FormItem>)} />
                    </TabsContent>
                </Tabs>
            )}
        </div>

        <div className="space-y-4">
            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                <div className="space-y-0.5">
                    <FormLabel>Thêm Đánh giá</FormLabel>
                </div>
                <FormControl>
                    <Switch
                        checked={showEvaluation}
                        onCheckedChange={(checked) => {
                            setShowEvaluation(checked);
                            if (!checked) {
                                form.setValue(`${basePath}.evaluation`, undefined);
                            } else {
                                form.setValue(`${basePath}.evaluation`, { type: 'text', criteria: { vi: '', en: '' }, options: [] });
                            }
                        }}
                    />
                </FormControl>
            </FormItem>

            {showEvaluation && (
                <EvaluationEditor form={form} basePath={`${basePath}.evaluation`} />
            )}
        </div>
      </div>
    );
}

function EvaluationEditor({ form, basePath }: { form: any, basePath: string }) {
    const { t } = useTranslation();
    const evaluationType = form.watch(`${basePath}.type`);

    return (
        <div className="space-y-4 pt-4 border-t">
            <h4 className="font-medium text-sm text-muted-foreground">Tiêu chí đánh giá</h4>

            <FormField
                control={form.control}
                name={`${basePath}.type`}
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Loại Đánh giá</FormLabel>
                        <Select onValueChange={(value) => {
                            field.onChange(value);
                            if (value === 'radio' && (!form.getValues(`${basePath}.options`) || form.getValues(`${basePath}.options`).length === 0)) {
                                form.setValue(`${basePath}.options`, [createDefaultOption()]);
                            }
                        }} defaultValue={field.value}>
                            <FormControl>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                                <SelectItem value="text">Văn bản (Tiêu chí dạng text)</SelectItem>
                                <SelectItem value="radio">Lựa chọn đơn (Tiêu chí dạng lựa chọn)</SelectItem>
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )}
            />

            <Tabs defaultValue="vi" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="vi">Ghi chú/Tiêu chí (VI)</TabsTrigger>
                    <TabsTrigger value="en">Note/Criteria (EN)</TabsTrigger>
                </TabsList>
                <TabsContent value="vi" className="mt-4">
                    <FormField
                        control={form.control}
                        name={`${basePath}.criteria.vi`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Nội dung hướng dẫn đánh giá (VI)</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Nhập tiêu chí hoặc ghi chú để hướng dẫn giáo viên cách đánh giá..." {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </TabsContent>
                <TabsContent value="en" className="mt-4">
                    <FormField
                        control={form.control}
                        name={`${basePath}.criteria.en`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Evaluation Guide Content (EN)</FormLabel>
                                <FormControl>
                                    <Textarea placeholder="Enter criteria or a note to guide the teacher on how to evaluate..." {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </TabsContent>
            </Tabs>
            
            {evaluationType === 'radio' && (
                <OptionsEditor form={form} fieldPath={basePath} />
            )}
        </div>
    )
}
