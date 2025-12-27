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
import { Loader2, PlusCircle, Trash2, GripVertical, FileText, CheckSquare, Baseline, TextCursor, Video, Sparkles } from 'lucide-react';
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
  text: bilingualRequiredSchema,
  type: z.enum(['single-choice', 'multiple-choice', 'text', 'textarea', 'video']),
  options: z.array(optionSchema).optional(),
  explanation: bilingualSchema.optional(),
  hasCorrectAnswer: z.boolean().default(true),
});

const quizFormSchema = z.object({
  title: bilingualRequiredSchema.refine(val => (val.vi && val.vi.length >= 3) || (val.en && val.en.length >= 3), {
    message: "quiz_title_min_chars",
  }),
  description: bilingualSchema.optional(),
  isPublic: z.boolean().default(false),
  requiresApproval: z.boolean().default(false),
  questions: z.array(questionSchema).min(1, "quiz_min_one_question"),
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

const defaultQuestion: z.infer<typeof questionSchema> = {
    text: { vi: '', en: '' },
    type: 'single-choice',
    options: [{ text: { vi: '', en: '' }, isCorrect: true }, { text: { vi: '', en: '' }, isCorrect: false }],
    explanation: { vi: '', en: '' },
    hasCorrectAnswer: true,
};

export function QuizForm({ quiz }: QuizFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);
  const [isAiQuizLoading, setIsAiQuizLoading] = useState(false);
  const [creationType, setCreationType] = useState<'manually' | 'from_course'>('manually');
  const [courseIdForGen, setCourseIdForGen] = useState('');
  const [debugLog, setDebugLog] = useState<string[]>([]);

  const form = useForm<QuizFormValues>({
    resolver: zodResolver(quizFormSchema),
    defaultValues: {
      title: { vi: '', en: '' },
      description: { vi: '', en: '' },
      isPublic: false,
      requiresApproval: false,
      questions: [defaultQuestion],
    }
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "questions"
  });
  
  useEffect(() => {
    if (quiz) {
        form.reset({
            title: getBilingualDefault(quiz.title),
            description: getBilingualDefault(quiz.description),
            isPublic: quiz.isPublic,
            requiresApproval: quiz.requiresApproval || false,
            questions: quiz.questions.map(q => ({
                ...q,
                text: getBilingualDefault(q.text),
                explanation: getBilingualDefault(q.explanation),
                options: q.options?.map(opt => ({
                    ...opt,
                    text: getBilingualDefault(opt.text),
                }))
            })),
        });
    } else {
        form.reset({
            title: { vi: '', en: '' },
            description: { vi: '', en: '' },
            isPublic: false,
            requiresApproval: false,
            questions: [defaultQuestion],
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
        
        const translatedQuestions = await Promise.all(
            values.questions.map(async (q) => {
                const translatedQuestion = await autoTranslateBilingualField(q.text);
                const translatedExplanation = q.explanation ? await autoTranslateBilingualField(q.explanation) : undefined;
                const translatedOptions = q.options ? await Promise.all(
                    q.options.map(async opt => ({
                        ...opt,
                        text: await autoTranslateBilingualField(opt.text)
                    }))
                ) : undefined;

                return {
                    ...q,
                    text: translatedQuestion,
                    explanation: translatedExplanation,
                    options: translatedOptions,
                };
            })
        );
        
        const finalValues = { 
            ...values,
            title: translatedTitle,
            description: translatedDescription,
            questions: translatedQuestions 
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

  const handleGenerateQuizFromCourse = async () => {
    let logs: string[] = [];
    const addLog = (message: string) => {
      const timestamp = new Date().toLocaleTimeString();
      logs = [...logs, `[${timestamp}] ${message}`];
      setDebugLog(logs);
    };
    
    setDebugLog([]);
    addLog('Starting AI Quiz Generation process...');
    
    if (!courseIdForGen) {
      addLog('ERROR: Course ID is empty.');
      toast({ variant: 'destructive', title: t('quiz_ai_no_content_title'), description: "Please enter a Course ID." });
      return;
    }
    
    setIsAiQuizLoading(true);
    addLog(`Fetching content for course ID: ${courseIdForGen}`);
    
    try {
      const course = await getCourseById(courseIdForGen);
      if (!course) {
        addLog(`ERROR: Course with ID ${courseIdForGen} not found.`);
        throw new Error(`Course with ID ${courseIdForGen} not found.`);
      }
      addLog(`Course found: "${typeof course.title === 'string' ? course.title : course.title.vi}".`);
    
      const getCourseContentForAI = (modules: Module[]): { vi: string; en: string } => {
        const content = { vi: '', en: '' };
        modules.forEach((module: Module) => {
          let moduleVi = '';
          let moduleEn = '';
          const moduleTitle = getBilingualDefault(module.title);
    
          if (module.transcript) {
            const transcriptContent = getBilingualDefault(module.transcript);
            moduleVi = transcriptContent.vi;
            moduleEn = transcriptContent.en;
          } else if (module.type === 'text') {
            const textContent = getBilingualDefault(module.content);
            moduleVi = textContent.vi;
            moduleEn = textContent.en;
          }
    
          if (moduleVi) content.vi += `Tiêu đề bài học: ${moduleTitle.vi}\nNội dung:\n${moduleVi}\n\n---\n\n`;
          if (moduleEn) content.en += `Lesson Title: ${moduleTitle.en}\nContent:\n${moduleEn}\n\n---\n\n`;
        });
        return content;
      };
    
      const courseContent = getCourseContentForAI(course.modules);
    
      if (!courseContent.vi.trim() && !courseContent.en.trim()) {
        addLog('ERROR: No text content or transcripts found in the course modules.');
        throw new Error('No content available in the course to generate a quiz from.');
      }
      addLog(`Extracted content. VI length: ${courseContent.vi.length}, EN length: ${courseContent.en.length}`);
    
      addLog('Sending request to /api/ai/generate-quiz...');
      const res = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseContent, numQuestions: 10 }),
      });
      addLog(`API response received with status: ${res.status}`);
    
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ detail: 'Could not parse error response.' }));
        addLog(`ERROR: API request failed. Status: ${res.status}. Body: ${JSON.stringify(errBody)}`);
        throw new Error(errBody?.detail || `API request failed with status ${res.status}`);
      }
    
      const result = await res.json();
      addLog('Successfully parsed API response.');
    
      if (!result?.questions?.length) {
        addLog('ERROR: AI response did not contain any questions.');
        throw new Error('No questions returned from AI');
      }
    
      addLog(`AI generated ${result.questions.length} questions. Setting form values...`);
      
      const transformedQuestions = result.questions.map((q: any) => ({
        text: q.question, // {vi: string, en: string}
        type: 'single-choice', 
        hasCorrectAnswer: true,
        explanation: q.explanation, // {vi: string, en: string}
        options: q.options.map((opt: any, index: number) => ({
           text: opt, // {vi: string, en: string}
           isCorrect: index === q.correctAnswer
        }))
      }));

      form.setValue('questions', transformedQuestions);
      
      const courseTitle = typeof course.title === 'string' ? {vi: course.title, en: ''} : course.title;
      form.setValue('title', {vi: `Quiz cho: ${courseTitle.vi}`, en: `Quiz for: ${courseTitle.en}`});
      form.setValue('description', {vi: `Một bài quiz được tạo tự động dựa trên nội dung của khóa học "${courseTitle.vi}".`, en: `An automatically generated quiz based on the content of course "${courseTitle.en}".`});
    
      toast({
        title: t('quiz_ai_generate_success_title'),
        description: t('quiz_ai_generate_success_desc', { count: result.questions.length }),
      });
      addLog('Process completed successfully.');
    
    } catch (error: any) {
      addLog(`FATAL ERROR: ${error.message}`);
      console.error('AI Quiz Generation Error (client):', error);
      toast({
        variant: 'destructive',
        title: t('quiz_ai_generate_fail_title'),
        description: t('quiz_ai_generate_fail_desc'),
      });
    } finally {
      setIsAiQuizLoading(false);
      addLog('AI Generation process finished.');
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
                        <FormMessage>{form.formState.errors.title?.message && t(form.formState.errors.title.message as any)}</FormMessage>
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
            <p className="text-sm text-muted-foreground">{t('quiz_questions_desc')}</p>
        </div>

        <RadioGroup value={creationType} onValueChange={(v) => setCreationType(v as any)} className="grid grid-cols-2 gap-4">
            <div>
                <RadioGroupItem value="manually" id="manually" className="peer sr-only" />
                <Label htmlFor="manually" className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary">
                    Tạo thủ công
                </Label>
            </div>
             <div>
                <RadioGroupItem value="from_course" id="from_course" className="peer sr-only" />
                <Label htmlFor="from_course" className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary">
                    Tạo từ Khóa học
                </Label>
            </div>
        </RadioGroup>

        {creationType === 'from_course' && (
            <div className="p-4 border rounded-lg space-y-4">
                <FormLabel>Tạo Quiz bằng AI từ một Khóa học</FormLabel>
                <FormDescription>Nhập ID của khóa học để tự động tạo câu hỏi dựa trên nội dung các bài học.</FormDescription>
                <div className="flex items-center gap-2">
                    <Input placeholder="Nhập Course ID..." value={courseIdForGen} onChange={(e) => setCourseIdForGen(e.target.value)} />
                    <Button type="button" onClick={handleGenerateQuizFromCourse} disabled={isAiQuizLoading}>
                        {isAiQuizLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Sparkles className="mr-2 h-4 w-4" />}
                        {t('quiz_generate_with_ai')}
                    </Button>
                </div>
                 {debugLog.length > 0 && (
                    <Card className="bg-muted/50 mt-4">
                        <CardContent className="p-4">
                            <p className="text-sm font-semibold text-foreground mb-2">Debug Console</p>
                            <pre className="text-xs text-muted-foreground bg-background p-3 rounded-md whitespace-pre-wrap h-48 overflow-auto">
                                <code>{debugLog.join('\n')}</code>
                            </pre>
                        </CardContent>
                    </Card>
                )}
            </div>
        )}

        <div className="space-y-6">
          {fields.map((field, index) => (
            <div key={field.id} className="rounded-lg border p-4 space-y-4 relative bg-muted/20">
                <div className="flex items-center justify-between">
                     <div className="flex items-center gap-2">
                        <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
                        <span className="font-semibold">{t('quiz_question_label', { index: index + 1 })}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <FormField
                            control={form.control}
                            name={`questions.${index}.type`}
                            render={({ field }) => (
                                <Select onValueChange={(value) => {
                                    field.onChange(value);
                                    const currentQuestion = form.getValues(`questions.${index}`);
                                    const newOptions = (value === 'single-choice' || value === 'multiple-choice') ? [{ text: {vi: '', en: ''}, isCorrect: false}] : [];
                                    form.setValue(`questions.${index}.options`, newOptions);
                                }} defaultValue={field.value}>
                                    <FormControl>
                                        <SelectTrigger className="w-[180px]">
                                            <SelectValue placeholder={t('quiz_question_type_placeholder')} />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        <SelectItem value="single-choice"><Baseline className="inline-block mr-2 h-4 w-4" />{t('quiz_type_single_choice')}</SelectItem>
                                        <SelectItem value="multiple-choice"><CheckSquare className="inline-block mr-2 h-4 w-4" />{t('quiz_type_multiple_choice')}</SelectItem>
                                        <SelectItem value="text"><TextCursor className="inline-block mr-2 h-4 w-4" />{t('quiz_type_text')}</SelectItem>
                                        <SelectItem value="textarea"><FileText className="inline-block mr-2 h-4 w-4" />{t('quiz_type_textarea')}</SelectItem>
                                        <SelectItem value="video"><Video className="inline-block mr-2 h-4 w-4" />{t('quiz_type_video')}</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                            />
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => fields.length > 1 && remove(index)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                </div>

                <Tabs defaultValue="vi" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                    </TabsList>
                    <TabsContent value="vi" className="mt-4 space-y-4">
                        <QuestionContentEditor form={form} questionIndex={index} lang="vi" />
                    </TabsContent>
                    <TabsContent value="en" className="mt-4 space-y-4">
                        <QuestionContentEditor form={form} questionIndex={index} lang="en" />
                    </TabsContent>
                </Tabs>
            </div>
          ))}
          <FormMessage>{form.formState.errors.questions?.message && t(form.formState.errors.questions.message as any)}</FormMessage>
          <Button type="button" variant="outline" size="sm" onClick={() => append(defaultQuestion)}><PlusCircle className="mr-2 h-4 w-4" />{t('quiz_add_question')}</Button>
        </div>

        <Button type="submit" disabled={isLoading}>
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {quiz ? t('quiz_update_button') : t('quiz_save_button')}
        </Button>
      </form>
    </Form>
  );
}

function QuestionContentEditor({ form, questionIndex, lang }: { form: any, questionIndex: number, lang: 'vi' | 'en' }) {
    const { t } = useTranslation();
    const questionType = useWatch({ control: form.control, name: `questions.${questionIndex}.type` });
    const hasCorrectAnswer = useWatch({ control: form.control, name: `questions.${questionIndex}.hasCorrectAnswer` });
    const { fields, append, remove } = useFieldArray({ control: form.control, name: `questions.${questionIndex}.options` });

    const handleRadioChange = (optionIndex: number) => {
        const currentOptions = form.getValues(`questions.${questionIndex}.options`);
        const newOptions = currentOptions.map((opt: any, idx: number) => ({
            ...opt,
            isCorrect: idx === optionIndex
        }));
        form.setValue(`questions.${questionIndex}.options`, newOptions, { shouldValidate: true });
    };
    
    return (
        <>
            <FormField
                control={form.control}
                name={`questions.${questionIndex}.text.${lang}`}
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>{t('quiz_question_content_label')} ({lang.toUpperCase()})</FormLabel>
                        <FormControl><Textarea placeholder={t('quiz_question_content_placeholder')} {...field} /></FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />

            {(questionType === 'single-choice' || questionType === 'multiple-choice') && (
                 <div className="space-y-2 pl-4 border-l-2">
                    <FormLabel>{t('quiz_options_label')} ({lang.toUpperCase()})</FormLabel>
                    {fields.map((item, optionIndex) => (
                        <div key={item.id} className="flex items-center gap-2">
                             {hasCorrectAnswer && lang === 'vi' && (
                                <FormControl>
                                    {questionType === 'single-choice' ? (
                                        <RadioGroup onValueChange={() => handleRadioChange(optionIndex)} >
                                            <RadioGroupItem value={String(optionIndex)} checked={form.watch(`questions.${questionIndex}.options.${optionIndex}.isCorrect`)} />
                                        </RadioGroup>
                                    ) : (
                                        <Checkbox 
                                            checked={form.watch(`questions.${questionIndex}.options.${optionIndex}.isCorrect`)}
                                            onCheckedChange={(checked) => {
                                                form.setValue(`questions.${questionIndex}.options.${optionIndex}.isCorrect`, !!checked, { shouldValidate: true });
                                            }}
                                        />
                                    )}
                                </FormControl>
                            )}
                             {(!hasCorrectAnswer || lang === 'en') && <div className="w-4 h-4 mr-2 flex-shrink-0" />}
                            <FormField
                                control={form.control}
                                name={`questions.${questionIndex}.options.${optionIndex}.text.${lang}`}
                                render={({ field }) => (
                                   <FormControl><Input {...field} placeholder={`${t('quiz_option_placeholder', { index: optionIndex + 1 })}`} /></FormControl>
                                )}
                            />
                            {lang === 'vi' && fields.length > 1 && <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => remove(optionIndex)}><Trash2 className="h-4 w-4" /></Button>}
                        </div>
                    ))}
                    {lang === 'vi' && (
                        <Button type="button" variant="outline" size="sm" onClick={() => append({ text: {vi: '', en: ''}, isCorrect: false })}>
                            <PlusCircle className="mr-2 h-4 w-4" />{t('quiz_add_option')}
                        </Button>
                    )}
                </div>
            )}
            
            {hasCorrectAnswer && (
                <FormField
                    control={form.control}
                    name={`questions.${questionIndex}.explanation.${lang}`}
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>{t('quiz_explanation_label')} ({lang.toUpperCase()})</FormLabel>
                            <FormControl><Textarea placeholder={t('quiz_explanation_placeholder')} {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            )}
        </>
    )
}
