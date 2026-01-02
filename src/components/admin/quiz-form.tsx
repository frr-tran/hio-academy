'use client';

import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, PlusCircle, Trash2, GripVertical, FileText, CheckSquare, Baseline, TextCursor, Video, Sparkles, FolderPlus, Calendar, Phone, Mail } from 'lucide-react';
import { Textarea } from '../ui/textarea';
import { createQuiz, updateQuiz, Quiz } from '@/firebase/quizzes';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Checkbox } from '../ui/checkbox';
import { useTranslation } from '@/hooks/use-translation';
import { Separator } from '../ui/separator';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '../ui/card';
import { getCourseById } from '@/firebase/courses';
import type { Module } from '@/firebase/courses';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { translateText } from '@/ai/flows/translate-text-flow';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';


const bilingualSchema = z.object({
  vi: z.string().optional(),
  en: z.string().optional(),
});

const bilingualRequiredSchema = bilingualSchema.refine(data => data.vi || data.en, {
    message: "This field must be filled in at least one language.",
});

const optionSchema = z.object({
  text: bilingualRequiredSchema,
  isCorrect: z.boolean().default(false),
});

const questionSchema = z.object({
  id: z.string(), // For react-hook-form keys, NOW MANDATORY
  text: bilingualRequiredSchema,
  type: z.enum(['single-choice', 'multiple-choice', 'text', 'textarea', 'video', 'date', 'tel', 'email']),
  options: z.array(optionSchema).optional(),
  explanation: bilingualSchema.optional(),
  hasCorrectAnswer: z.boolean().default(true),
});

const questionGroupSchema = z.object({
  id: z.string(),
  title: bilingualRequiredSchema,
  questions: z.array(questionSchema).min(1, "Question group must have at least one question."),
});

const quizFormSchema = z.object({
  title: bilingualRequiredSchema.refine(val => (val.vi && val.vi.length >= 3) || (val.en && val.en.length >= 3), {
    message: "quiz_title_min_chars",
  }),
  description: bilingualSchema.optional(),
  isPublic: z.boolean().default(false),
  requiresApproval: z.boolean().default(false),
  enableScoring: z.boolean().default(true),
  questions: z.array(questionSchema),
  groups: z.array(questionGroupSchema),
}).refine(data => data.questions.length > 0 || data.groups.length > 0, {
    message: "quiz_min_one_question",
    path: ["questions"], // Attach error to a field for display
});


type QuizFormValues = z.infer<typeof quizFormSchema>;

interface QuizFormProps {
    quiz?: Quiz | null;
}

const getBilingualDefault = (field: any) => {
    if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
        return { vi: field.vi || '', en: field.en || '' };
    }
    if (typeof field === 'string') {
        return { vi: field, en: field };
    }
    return { vi: '', en: '' };
}

const createDefaultQuestion = (): z.infer<typeof questionSchema> => ({
    id: `q_${Date.now()}_${Math.random()}`,
    text: { vi: '', en: '' },
    type: 'single-choice',
    options: [{ text: { vi: '', en: '' }, isCorrect: true }, { text: { vi: '', en: '' }, isCorrect: false }],
    explanation: { vi: '', en: '' },
    hasCorrectAnswer: true,
});

const createDefaultGroup = (): z.infer<typeof questionGroupSchema> => ({
    id: `g_${Date.now()}_${Math.random()}`,
    title: { vi: 'Nhóm câu hỏi mới', en: 'New Question Group' },
    questions: [createDefaultQuestion()]
});

export function QuizForm({ quiz }: QuizFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);
  const [isAiQuizLoading, setIsAiQuizLoading] = useState(false);
  const [creationType, setCreationType] = useState<'manually' | 'from_course'>('manually');
  const [courseIdForGen, setCourseIdForGen] = useState('');

  const form = useForm<QuizFormValues>({
    resolver: zodResolver(quizFormSchema),
    defaultValues: {
      title: { vi: '', en: '' },
      description: { vi: '', en: '' },
      isPublic: false,
      requiresApproval: false,
      enableScoring: true,
      questions: [],
      groups: [],
    }
  });

  const { fields: questionFields, append: appendQuestion, remove: removeQuestion } = useFieldArray({
    control: form.control,
    name: "questions"
  });
  
  const { fields: groupFields, append: appendGroup, remove: removeGroup } = useFieldArray({
    control: form.control,
    name: "groups"
  });
  
  useEffect(() => {
    if (quiz) {
        form.reset({
            title: getBilingualDefault(quiz.title),
            description: getBilingualDefault(quiz.description),
            isPublic: quiz.isPublic,
            requiresApproval: quiz.requiresApproval || false,
            enableScoring: quiz.enableScoring === undefined ? true : quiz.enableScoring,
            questions: (quiz.questions || []).map(q => ({
                id: q.id || `q_${Date.now()}_${Math.random()}`, // Ensure ID exists
                ...q,
                text: getBilingualDefault(q.text),
                explanation: getBilingualDefault(q.explanation),
                options: q.options?.map(opt => ({
                    ...opt,
                    text: getBilingualDefault(opt.text),
                }))
            })),
            groups: (quiz.groups || []).map(g => ({
                id: g.id || `g_${Date.now()}_${Math.random()}`, // Ensure ID exists
                title: getBilingualDefault(g.title),
                questions: g.questions.map(q => ({
                    id: q.id || `q_grouped_${Date.now()}_${Math.random()}`, // Ensure ID exists
                     ...q,
                    text: getBilingualDefault(q.text),
                    explanation: getBilingualDefault(q.explanation),
                    options: q.options?.map(opt => ({
                        ...opt,
                        text: getBilingualDefault(opt.text),
                    }))
                }))
            }))
        });
    } else {
        form.reset({
            title: { vi: '', en: '' },
            description: { vi: '', en: '' },
            isPublic: false,
            requiresApproval: false,
            enableScoring: true,
            questions: [createDefaultQuestion()],
            groups: [],
        });
    }
  }, [quiz, form]);

  const autoTranslateBilingualField = async (field: { vi?: string; en?: string }): Promise<{ vi: string; en: string }> => {
    const viText = field.vi || '';
    const enText = field.en || '';

    if (!viText && !enText) return { vi: '', en: '' };

    if (viText && !enText) {
        const { translatedText } = await translateText({ textToTranslate: viText, targetLanguage: 'English' });
        return { vi: viText, en: translatedText };
    }
    if (enText && !viText) {
        const { translatedText } = await translateText({ textToTranslate: enText, targetLanguage: 'Vietnamese' });
        return { vi: translatedText, en: enText };
    }
    return { vi: viText, en: enText };
  };

  async function onSubmit(values: QuizFormValues) {
    if (!user) {
        toast({
            variant: "destructive",
            title: t('error'),
            description: t('must_login_to_manage_quiz')
        });
        return;
    };
    setIsLoading(true);
    try {
        const translatedTitle = await autoTranslateBilingualField(values.title);
        const translatedDescription = values.description ? await autoTranslateBilingualField(values.description) : undefined;
        
        const translateQuestions = async (questions: any[]) => {
            return Promise.all(questions.map(async (q) => {
                const translatedQuestion = await autoTranslateBilingualField(q.text);
                const translatedExplanation = q.explanation ? await autoTranslateBilingualField(q.explanation) : undefined;
                const translatedOptions = q.options ? await Promise.all(
                    q.options.map(async (opt: any) => ({
                        ...opt,
                        text: await autoTranslateBilingualField(opt.text)
                    }))
                ) : undefined;
                return { ...q, text: translatedQuestion, explanation: translatedExplanation, options: translatedOptions };
            }));
        };

        const translatedQuestions = await translateQuestions(values.questions);
        const translatedGroups = await Promise.all(values.groups.map(async g => {
            const translatedGroupTitle = await autoTranslateBilingualField(g.title);
            const translatedGroupQuestions = await translateQuestions(g.questions);
            return { ...g, title: translatedGroupTitle, questions: translatedGroupQuestions };
        }));

        
        const finalValues = { 
            ...values,
            title: translatedTitle,
            description: translatedDescription,
            questions: translatedQuestions,
            groups: translatedGroups,
        };

        if (quiz) {
            await updateQuiz(quiz.id, finalValues);
            toast({ title: t('success'), description: t('quiz_update_success_desc') });
        } else {
            await createQuiz({
                ...finalValues,
                createdBy: user.uid,
            });
            toast({ title: t('success'), description: t('quiz_create_success_desc') });
        }
        router.push('/admin/quizzes');
        router.refresh();
    } catch (error) {
        console.error("Failed to save quiz:", error);
        toast({
            variant: "destructive",
            title: t('quiz_save_fail_title'),
            description: t('quiz_save_fail_desc')
        });
    } finally {
        setIsLoading(false);
    }
  }
  
    const handleGenerateQuiz = async () => {
        if (!courseIdForGen.trim()) {
            toast({ variant: 'destructive', title: "Lỗi", description: "Vui lòng nhập ID khóa học." });
            return;
        }

        setIsAiQuizLoading(true);
        
        try {
            const res = await fetch('/api/ai/generate-quiz', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ courseId: courseIdForGen, numQuestions: 10 }),
            });
    
            if (!res.ok) {
                const errBody = await res.json().catch(() => ({}));
                throw new Error(errBody?.error || `API request failed with status ${res.status}`);
            }
    
            const result = await res.json();
            if (!result?.questions?.length) {
                throw new Error('No questions returned from AI');
            }
            
            // Transform the AI response to match the form's schema
            const formQuestions = result.questions.map((q: any) => ({
                id: `q_${Date.now()}_${Math.random()}`, // New ID for the form
                text: q.question,
                type: 'single-choice',
                hasCorrectAnswer: true,
                explanation: q.explanation,
                options: q.options.map((opt: { vi: string, en: string }, index: number) => ({
                    text: opt,
                    isCorrect: index === q.correctAnswer
                }))
            }));
    
            form.setValue('questions', formQuestions);
            form.setValue('groups', []); // Clear groups when generating new questions
            toast({
                title: "Tạo câu hỏi thành công!",
                description: `Đã tạo ${result.questions.length} câu hỏi từ nội dung khóa học.`,
            });
        } catch (error: any) {
            console.error('AI Quiz Generation Error (client):', error);
            toast({
                variant: 'destructive',
                title: "Tạo câu hỏi thất bại",
                description: error.message || "Đã xảy ra lỗi khi tạo câu hỏi bằng AI. Vui lòng thử lại.",
            });
        } finally {
            setIsAiQuizLoading(false);
        }
    };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        
        <Tabs defaultValue="vi" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                <TabsTrigger value="en">English</TabsTrigger>
            </TabsList>
            <TabsContent value="vi" className="mt-4 space-y-4">
                <FormField
                    control={form.control}
                    name="title.vi"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>{t('quiz_title_label')} (VI)</FormLabel>
                        <FormControl><Input placeholder={t('quiz_title_placeholder')} {...field} /></FormControl>
                        <FormMessage>{form.formState.errors.title?.root?.message && t(form.formState.errors.title.root.message as any)}</FormMessage>
                        </FormItem>
                    )}
                />
                 <FormField
                    control={form.control}
                    name="description.vi"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>{t('quiz_description_label')} (VI)</FormLabel>
                        <FormControl><Textarea placeholder={t('quiz_description_placeholder')} {...field} /></FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
            </TabsContent>
            <TabsContent value="en" className="mt-4 space-y-4">
                <FormField
                    control={form.control}
                    name="title.en"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Quiz Title (EN)</FormLabel>
                        <FormControl><Input placeholder="e.g., Basic Knowledge Check" {...field} /></FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
                 <FormField
                    control={form.control}
                    name="description.en"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Description (EN)</FormLabel>
                        <FormControl><Textarea placeholder="Briefly describe the purpose of this quiz..." {...field} /></FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
            </TabsContent>
        </Tabs>
        
        <div className="space-y-4">
            <FormField
                control={form.control}
                name="enableScoring"
                render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                    <FormLabel>Chấm điểm tự động</FormLabel>
                    <FormDescription>
                        Nếu bật, hệ thống sẽ tự động chấm điểm dựa trên đáp án đúng.
                    </FormDescription>
                    </div>
                    <FormControl>
                    <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                    />
                    </FormControl>
                </FormItem>
                )}
            />
             <FormField
                control={form.control}
                name="requiresApproval"
                render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                    <FormLabel>{t('quiz_approval_label')}</FormLabel>
                    <FormDescription>
                        {t('quiz_approval_desc')}
                    </FormDescription>
                    </div>
                    <FormControl>
                    <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                    />
                    </FormControl>
                </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="isPublic"
                render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                    <FormLabel>{t('public_toggle')}</FormLabel>
                    <FormDescription>
                        {t('quiz_public_desc')}
                    </FormDescription>
                    </div>
                    <FormControl>
                    <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                    />
                    </FormControl>
                </FormItem>
                )}
            />
        </div>

        <Separator />

        <div>
            <h3 className="text-lg font-medium">{t('quiz_questions_title')}</h3>
             <RadioGroup defaultValue="manually" onValueChange={(v: 'manually' | 'from_course') => setCreationType(v)} className="mt-2 flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                    <RadioGroupItem value="manually" id="manually" />
                    <Label htmlFor="manually">Tạo thủ công</Label>
                </div>
                <div className="flex items-center space-x-2">
                    <RadioGroupItem value="from_course" id="from_course" />
                    <Label htmlFor="from_course">Tạo tự động từ khóa học</Label>
                </div>
            </RadioGroup>
        </div>

        {creationType === 'from_course' && (
            <Card className="p-4 bg-muted/20">
                <CardContent className="p-0 space-y-4">
                    <p className="text-sm text-muted-foreground">Nhập ID khóa học để AI tạo câu hỏi từ nội dung của nó.</p>
                    <div className="flex gap-2">
                        <Input 
                            placeholder="Nhập Course ID..." 
                            value={courseIdForGen}
                            onChange={(e) => setCourseIdForGen(e.target.value)}
                        />
                        <Button type="button" onClick={handleGenerateQuiz} disabled={isAiQuizLoading}>
                            {isAiQuizLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Sparkles className="mr-2 h-4 w-4" />}
                            Tạo câu hỏi
                        </Button>
                    </div>
                </CardContent>
            </Card>
        )}

        <div className="space-y-6">
            {questionFields.map((field, index) => (
                <QuestionEditor key={field.id} form={form} questionIndex={index} removeQuestion={removeQuestion} />
            ))}
            
            {groupFields.map((group, groupIndex) => (
                <QuestionGroupEditor key={group.id} form={form} groupIndex={groupIndex} removeGroup={removeGroup} />
            ))}
            
            <FormMessage>{form.formState.errors.questions?.root?.message && t(form.formState.errors.questions.root.message as any)}</FormMessage>
        </div>

        <div className="flex gap-2">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm">
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Thêm mới
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => appendQuestion(createDefaultQuestion())}>
                        <FileText className="mr-2 h-4 w-4" />
                        {t('quiz_add_question')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => appendGroup(createDefaultGroup())}>
                        <FolderPlus className="mr-2 h-4 w-4" />
                        Thêm Nhóm câu hỏi
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>

        <Separator />

        <Button type="submit" disabled={isLoading}>
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {quiz ? t('quiz_update_button') : t('quiz_save_button')}
        </Button>
      </form>
    </Form>
  );
}

function QuestionGroupEditor({ form, groupIndex, removeGroup }: { form: any, groupIndex: number, removeGroup: (index: number) => void }) {
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: `groups.${groupIndex}.questions`
    });

    const handleAppendQuestion = () => {
        append(createDefaultQuestion());
    };

    return (
        <Card className="p-4 bg-muted/30">
            <CardContent className="p-0 space-y-4">
                <div className="flex items-center justify-between">
                    <FormField
                        control={form.control}
                        name={`groups.${groupIndex}.title.vi`}
                        render={({ field }) => (
                            <FormItem className="flex-1">
                                <FormLabel>Tiêu đề nhóm (VI)</FormLabel>
                                <FormControl><Input {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeGroup(groupIndex)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                </div>
                 <FormField
                    control={form.control}
                    name={`groups.${groupIndex}.title.en`}
                    render={({ field }) => (
                        <FormItem className="flex-1">
                            <FormLabel>Group Title (EN)</FormLabel>
                            <FormControl><Input {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <div className="pl-4 border-l-4 border-primary/20 space-y-4">
                    {fields.map((question, questionIndex) => (
                        <QuestionEditor key={question.id} form={form} questionIndex={questionIndex} removeQuestion={remove} isGrouped groupIndex={groupIndex}/>
                    ))}
                    <Button type="button" variant="ghost" size="sm" onClick={handleAppendQuestion}>
                        <PlusCircle className="mr-2 h-4 w-4" />Thêm câu hỏi vào nhóm
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}


function QuestionEditor({ form, questionIndex, removeQuestion, isGrouped, groupIndex }: { form: any, questionIndex: number, removeQuestion: (index: number) => void, isGrouped?: boolean, groupIndex?: number }) {
    const questionPath = isGrouped ? `groups.${groupIndex}.questions.${questionIndex}` : `questions.${questionIndex}`;

    return (
        <div className="rounded-lg border p-4 space-y-4 relative bg-background">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
                    <span className="font-semibold">Câu hỏi {questionIndex + 1}</span>
                </div>
                <div className="flex items-center gap-2">
                    <FormField
                        control={form.control}
                        name={`${questionPath}.type`}
                        render={({ field }) => (
                            <Select onValueChange={(value) => {
                                field.onChange(value);
                                const currentQuestion = form.getValues(questionPath);
                                const newOptions = (value === 'single-choice' || value === 'multiple-choice') ? [{ text: {vi: '', en: ''}, isCorrect: false}] : [];
                                form.setValue(`${questionPath}.options`, newOptions);
                            }} defaultValue={field.value}>
                                <FormControl>
                                    <SelectTrigger className="w-[180px]">
                                        <SelectValue placeholder="Chọn loại câu hỏi..." />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    <SelectItem value="single-choice"><Baseline className="inline-block mr-2 h-4 w-4" />Lựa chọn đơn</SelectItem>
                                    <SelectItem value="multiple-choice"><CheckSquare className="inline-block mr-2 h-4 w-4" />Nhiều lựa chọn</SelectItem>
                                    <SelectItem value="text"><TextCursor className="inline-block mr-2 h-4 w-4" />Văn bản ngắn</SelectItem>
                                    <SelectItem value="textarea"><FileText className="inline-block mr-2 h-4 w-4" />Văn bản dài</SelectItem>
                                    <SelectItem value="video"><Video className="inline-block mr-2 h-4 w-4" />Video</SelectItem>
                                    <SelectItem value="date"><Calendar className="inline-block mr-2 h-4 w-4" />Ngày sinh</SelectItem>
                                    <SelectItem value="tel"><Phone className="inline-block mr-2 h-4 w-4" />Số điện thoại</SelectItem>
                                    <SelectItem value="email"><Mail className="inline-block mr-2 h-4 w-4" />Email</SelectItem>
                                </SelectContent>
                            </Select>
                        )}
                        />
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeQuestion(questionIndex)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
            </div>

            <Tabs defaultValue="vi" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                    <TabsTrigger value="en">English</TabsTrigger>
                </TabsList>
                <TabsContent value="vi" className="mt-4 space-y-4">
                    <QuestionContentEditor form={form} questionPath={questionPath} lang="vi" />
                </TabsContent>
                <TabsContent value="en" className="mt-4 space-y-4">
                    <QuestionContentEditor form={form} questionPath={questionPath} lang="en" />
                </TabsContent>
            </Tabs>
        </div>
    );
}

function QuestionContentEditor({ form, questionPath, lang }: { form: any, questionPath: string, lang: 'vi' | 'en' }) {
    const questionType = useWatch({ control: form.control, name: `${questionPath}.type` });
    const { fields, append, remove } = useFieldArray({ control: form.control, name: `${questionPath}.options` });

    const handleRadioChange = (optionIndex: number) => {
        const currentOptions = form.getValues(`${questionPath}.options`);
        const newOptions = currentOptions.map((opt: any, idx: number) => ({
            ...opt,
            isCorrect: idx === optionIndex
        }));
        form.setValue(`${questionPath}.options`, newOptions, { shouldValidate: true });
    };
    
    return (
        <>
            <FormField
                control={form.control}
                name={`${questionPath}.text.${lang}`}
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Nội dung câu hỏi ({lang.toUpperCase()})</FormLabel>
                        <FormControl><Textarea placeholder="Nhập nội dung câu hỏi..." {...field} value={field.value || ''} onChange={(e) => field.onChange(e.target.value)} /></FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />

            {(questionType === 'single-choice' || questionType === 'multiple-choice') && (
                 <div className="space-y-2 pl-4 border-l-2">
                    <FormLabel>Các lựa chọn ({lang.toUpperCase()})</FormLabel>
                    {fields.map((item, optionIndex) => (
                        <div key={item.id} className="flex items-center gap-2">
                             {lang === 'vi' && (
                                <FormControl>
                                    {questionType === 'single-choice' ? (
                                        <RadioGroup onValueChange={() => handleRadioChange(optionIndex)} >
                                            <RadioGroupItem value={String(optionIndex)} checked={form.watch(`${questionPath}.options.${optionIndex}.isCorrect`)} />
                                        </RadioGroup>
                                    ) : (
                                        <Checkbox 
                                            checked={form.watch(`${questionPath}.options.${optionIndex}.isCorrect`)}
                                            onCheckedChange={(checked) => {
                                                form.setValue(`${questionPath}.options.${optionIndex}.isCorrect`, !!checked, { shouldValidate: true });
                                            }}
                                        />
                                    )}
                                </FormControl>
                            )}
                             {lang === 'en' && <div className="w-4 h-4 mr-2 flex-shrink-0" />}
                            <FormField
                                control={form.control}
                                name={`${questionPath}.options.${optionIndex}.text.${lang}`}
                                render={({ field }) => (
                                   <FormControl><Input {...field} placeholder={`Lựa chọn ${optionIndex + 1}...`} value={field.value || ''} onChange={(e) => field.onChange(e.target.value)} /></FormControl>
                                )}
                            />
                            {lang === 'vi' && fields.length > 1 && <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => remove(optionIndex)}><Trash2 className="h-4 w-4" /></Button>}
                        </div>
                    ))}
                    {lang === 'vi' && (
                        <Button type="button" variant="outline" size="sm" onClick={() => append({ text: {vi: '', en: ''}, isCorrect: false })}>
                            <PlusCircle className="mr-2 h-4 w-4" />Thêm lựa chọn
                        </Button>
                    )}
                </div>
            )}
            
            <FormField
                control={form.control}
                name={`${questionPath}.explanation.${lang}`}
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Lời giải thích ({lang.toUpperCase()})</FormLabel>
                        <FormControl><Textarea placeholder="Giải thích tại sao đáp án này đúng..." {...field} value={field.value || ''} onChange={(e) => field.onChange(e.target.value)} /></FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </>
    )
}
