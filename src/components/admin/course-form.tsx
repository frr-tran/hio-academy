
'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useRef, useEffect, DragEvent } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { createCourse, updateCourse, uploadVideo, uploadModuleFile, Course, Module, uploadThumbnail } from '@/firebase/courses';
import { Loader2, Upload, PlusCircle, Trash2, File as FileIcon, Link as LinkIcon, Type, Image as ImageIcon, Sparkles, TestTube2, Workflow, UserCheck, GripVertical } from 'lucide-react';
import { Progress } from '../ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { RichTextEditor } from '../ui/rich-text-editor';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useTranslation } from '@/hooks/use-translation';
import { Textarea } from '../ui/textarea';
import { cn } from '@/lib/utils';

const bilingualSchema = z.object({
    vi: z.string().min(1, { message: 'Nội dung tiếng Việt không được để trống.' }),
    en: z.string().min(1, { message: 'Nội dung tiếng Anh không được để trống.' }),
});

const quizQuestionSchema = z.object({
  question: bilingualSchema,
  options: z.array(bilingualSchema).min(2, "Phải có ít nhất 2 lựa chọn."),
  correctAnswer: z.number().min(0, "Vui lòng chọn đáp án đúng."),
  explanation: bilingualSchema,
});

const moduleSchema = z.object({
    title: bilingualSchema,
    type: z.enum(['text', 'videoUrl', 'videoUpload', 'file']),
    content: z.string().optional(), // For 'text' type and 'videoUrl'
    transcript: z.union([
        z.string(),
        z.object({ vi: z.string().optional(), en: z.string().optional() })
    ]).nullable().optional(),
    fileUrl: z.string().optional(), // For 'videoUpload', 'file' types after upload
    file: z.any().optional(),
    fileName: z.string().optional(),
});

const courseFlowActionSchema = z.object({
    type: z.enum(['quiz', 'approval', 'videoSubmission', 'interview']),
    description: z.string().optional(),
    prompt: z.string().optional(),
    quizId: z.string().optional(),
});

const courseFlowSchema = z.object({
    isEnabled: z.boolean().default(false),
    beforeEnroll: z.array(courseFlowActionSchema).optional(),
    afterLearning: z.array(courseFlowActionSchema).optional(),
})

const courseFormSchema = z.object({
  title: bilingualSchema,
  description: bilingualSchema,
  level: z.enum(['beginner', 'intermediate', 'advanced'], {
    required_error: "Bạn cần chọn một cấp độ khóa học.",
  }),
  isPublic: z.boolean(),
  modules: z.array(moduleSchema).min(1, { message: "Khóa học phải có ít nhất một mô-đun."}),
  quiz: z.array(quizQuestionSchema).optional(),
  courseFlow: courseFlowSchema.optional(),
});

type CourseFormValues = z.infer<typeof courseFormSchema>;
type QuizQuestionValues = z.infer<typeof quizQuestionSchema>;
export type CourseFlowActionType = z.infer<typeof courseFlowActionSchema>['type'];


interface CourseFormProps {
  course?: Course;
}

export function CourseForm({ course }: CourseFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isAiQuizLoading, setIsAiQuizLoading] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const { t, language } = useTranslation();

  const getBilingualDefault = (field: any) => {
    if (typeof field === 'object' && field !== null && 'vi' in field && 'en' in field) {
        return field;
    }
    if (typeof field === 'string') {
        return { vi: field, en: field };
    }
    return { vi: '', en: '' };
  }

  const defaultModule: z.infer<typeof moduleSchema> = {
    title: { vi: '', en: '' },
    type: 'text',
    content: '',
    transcript: '',
  };
  
  const defaultQuestion: QuizQuestionValues = {
    question: { vi: '', en: '' },
    options: [{ vi: '', en: '' }, { vi: '', en: '' }],
    correctAnswer: 0,
    explanation: { vi: '', en: '' },
  };

  const form = useForm<CourseFormValues>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: {
      title: getBilingualDefault(course?.title),
      description: getBilingualDefault(course?.description),
      level: course?.level || 'beginner',
      isPublic: course?.isPublic === undefined ? false : course.isPublic,
      modules: course?.modules.map(m => ({
          ...m,
          title: getBilingualDefault(m.title), 
          transcript: m.transcript, 
          file: undefined,
          fileUrl: m.fileUrl ?? undefined,
          fileName: m.fileName ?? undefined,
        })) || [defaultModule],
      quiz: (course as any)?.quiz?.map((q: any) => ({
        ...q,
        question: getBilingualDefault(q.question),
        options: q.options.map((opt: any) => getBilingualDefault(opt)),
        explanation: getBilingualDefault(q.explanation),
      })) || [],
      courseFlow: (course as any)?.courseFlow || { isEnabled: false, beforeEnroll: [], afterLearning: [] },
    },
  });

  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "modules"
  });

  useEffect(() => {
    if(course) {
        form.reset({
            title: getBilingualDefault(course.title),
            description: getBilingualDefault(course.description),
            level: course.level || 'beginner',
            isPublic: course.isPublic === undefined ? false : course.isPublic,
            modules: course.modules && course.modules.length > 0 ? course.modules.map(m => ({
                ...m,
                title: getBilingualDefault(m.title),
                transcript: m.transcript,
                file: undefined,
                fileUrl: m.fileUrl ?? undefined,
                fileName: m.fileName ?? undefined,
            })) : [defaultModule],
            quiz: (course as any)?.quiz?.map((q: any) => ({
                ...q,
                question: getBilingualDefault(q.question),
                options: q.options.map((opt: any) => getBilingualDefault(opt)),
                explanation: getBilingualDefault(q.explanation),
            })) || [],
            courseFlow: (course as any)?.courseFlow || { isEnabled: false, beforeEnroll: [], afterLearning: [] },
        });
    } else {
        form.reset({
            title: { vi: '', en: '' },
            description: { vi: '', en: '' },
            level: 'beginner',
            isPublic: false,
            modules: [defaultModule],
            quiz: [],
            courseFlow: { isEnabled: false, beforeEnroll: [], afterLearning: [] },
        });
    }
    setVideoFile(null);
    setThumbnailFile(null);
    setUploadProgress(0);
  }, [course, form]);

  const handleVideoSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setVideoFile(file);
    }
  };

  const handleThumbnailSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
        setThumbnailFile(file);
    }
  };

  const handleModuleFileSelect = (index: number, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const currentModule = form.getValues(`modules.${index}`);
      update(index, { ...currentModule, file: file, fileName: file.name });
    }
  };


  async function onSubmit(values: CourseFormValues) {
    if (!user) {
        toast({ variant: 'destructive', title: t('error'), description: t('must_login_to_manage_course') });
        return;
    }
    setIsLoading(true);
    setUploadProgress(0);

    const uploadStates: { [key: string]: number } = {};
    let totalUploadTasks = 0;

    const createProgressTracker = (key: string) => {
        if (uploadStates[key] === undefined) {
            totalUploadTasks++;
            uploadStates[key] = 0;
        }
        return (progress: number) => {
            uploadStates[key] = progress;
            const totalProgress = Object.values(uploadStates).reduce((sum, p) => sum + p, 0);
            setUploadProgress(totalUploadTasks > 0 ? totalProgress / totalUploadTasks : 0);
        };
    };

    try {
        let newVideoUrl = course?.videoUrl;
        let newThumbnailUrl = course?.thumbnailUrl;

        const mainUploads: Promise<any>[] = [];
        if (videoFile) {
            mainUploads.push(uploadVideo(videoFile, createProgressTracker('introVideo')).then(url => newVideoUrl = url));
        }
        if (thumbnailFile) {
            mainUploads.push(uploadThumbnail(thumbnailFile, createProgressTracker('thumbnail')).then(url => newThumbnailUrl = url));
        }
        if(mainUploads.length > 0) {
            await Promise.all(mainUploads);
        }

        const modulesToUpload = values.modules.map((module, index) => ({ module, index }))
            .filter(({ module }) => (module.type === 'videoUpload' || module.type === 'file') && module.file instanceof File);

        let moduleUrls: (string | null)[] = values.modules.map(m => m.fileUrl || null);

        if (modulesToUpload.length > 0) {
            const moduleUploadPromises = modulesToUpload.map(({ module, index }) => 
                uploadModuleFile(module.file, createProgressTracker(`module_${index}`))
            );
            const resolvedModuleUrls = await Promise.all(moduleUploadPromises);
            
            modulesToUpload.forEach((item, i) => {
                moduleUrls[item.index] = resolvedModuleUrls[i];
            });
        }
        
        const processedModules: Module[] = values.modules.map((module, index) => {
            let finalFileUrl = moduleUrls[index];
            if (module.type === 'videoUrl') {
                finalFileUrl = module.content || null;
            }

            return {
                title: module.title,
                type: module.type,
                content: module.type === 'text' ? (module.content || '') : '',
                transcript: module.transcript || null,
                fileUrl: finalFileUrl,
                fileName: module.fileName ?? null,
            };
        });

      const status = values.isPublic ? 'published' : 'draft';

      if (course) {
        const courseData: Partial<Omit<Course, 'id' | 'createdAt' | 'updatedAt'>> & { quiz?: any } = {
            ...values,
            status,
            videoUrl: newVideoUrl,
            thumbnailUrl: newThumbnailUrl,
            modules: processedModules,
        };

        await updateCourse(course.id, courseData);
        toast({
          title: t('course_updated_success'),
          description: t('course_updated_desc'),
        });
      } else {
        const courseData: Omit<Course, 'id' | 'createdAt' | 'updatedAt'> & { quiz?: any } = {
            ...values,
            status,
            videoUrl: newVideoUrl,
            thumbnailUrl: newThumbnailUrl,
            modules: processedModules,
            createdBy: user.uid,
            averageRating: 0,
            ratingCount: 0,
        };
        await createCourse(courseData);
        toast({
          title: t('course_created_success'),
          description: t('course_created_desc'),
        });
      }
      router.push('/admin/courses');
    } catch (error: any) {
      console.error('Lỗi gửi khóa học:', error);
      toast({
        variant: 'destructive',
        title: t('submission_failed'),
        description: t('unexpected_error_try_again'),
      });
    } finally {
      setIsLoading(false);
      setUploadProgress(0);
    }
  }

  const renderModuleContentInput = (index: number) => {
    const moduleType = form.watch(`modules.${index}.type`);
    const currentModule = form.getValues(`modules.${index}`);

    switch (moduleType) {
        case 'text':
            return (
                <FormField
                    control={form.control}
                    name={`modules.${index}.content`}
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>{t('content')}</FormLabel>
                            <FormControl>
                                <RichTextEditor {...field} placeholder={t('ci_module_content')}/>
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            );
        case 'videoUrl':
             return (
                 <FormField
                    control={form.control}
                    name={`modules.${index}.content`}
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>{t('video_url')}</FormLabel>
                            <FormControl>
                                <Input placeholder="https://example.com/video.mp4" {...field} value={field.value || ''} disabled={isLoading} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            );
        case 'videoUpload':
        case 'file':
             return (
                <FormItem>
                    <FormLabel>{moduleType === 'videoUpload' ? t('video_header') : t('upload_file')}</FormLabel>
                    <FormControl>
                         <Input
                            type="file"
                            className="hidden"
                            accept={moduleType === 'videoUpload' ? 'video/*' : '*/*'}
                            onChange={(e) => handleModuleFileSelect(index, e)}
                            id={`module-file-input-${index}`}
                            disabled={isLoading}
                        />
                    </FormControl>
                   <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={() => document.getElementById(`module-file-input-${index}`)?.click()}
                        disabled={isLoading}
                    >
                        <Upload className="mr-2 h-4 w-4" />
                        {currentModule.fileName ? t('change_file') : t('upload_file')}
                    </Button>
                    {(currentModule.fileName) && <FormDescription>{t('selected_file', { fileName: currentModule.fileName })}</FormDescription>}
                    {currentModule.fileUrl && !currentModule.file && <FormDescription>{t('current_file_uploaded')}</FormDescription>}
                    <FormMessage>{form.formState.errors.modules?.[index]?.file?.message as string}</FormMessage>
                </FormItem>
            );
        default:
            return null;
    }
  }

  const handleGenerateQuiz = async () => {
    setIsAiQuizLoading(true);
    const modules = form.getValues('modules');

    const getCourseContentForAI = (modules: any[]): { vi: string; en: string } => {
        const content = { vi: '', en: '' };
        modules.forEach((module: any) => {
            let moduleVi = '';
            let moduleEn = '';
    
            if (module.transcript) {
                if (typeof module.transcript === 'string') {
                    moduleVi = module.transcript;
                    moduleEn = module.transcript;
                } else if (typeof module.transcript === 'object') {
                    moduleVi = module.transcript.vi || '';
                    moduleEn = module.transcript.en || '';
                }
            } else if (module.type === 'text') {
                if(typeof module.content === 'string') {
                    moduleVi = module.content;
                    moduleEn = module.content;
                } else if (typeof module.content === 'object' && module.content) {
                    moduleVi = (module.content as any).vi || '';
                    moduleEn = (module.content as any).en || '';
                }
            }
    
            if (moduleVi) content.vi += `Tiêu đề bài học: ${getBilingualDefault(module.title).vi}\nNội dung:\n${moduleVi}\n\n---\n\n`;
            if (moduleEn) content.en += `Lesson Title: ${getBilingualDefault(module.title).en}\nContent:\n${moduleEn}\n\n---\n\n`;
        });
        return content;
    };
    
    const courseContent = getCourseContentForAI(modules);

    if (!courseContent.vi.trim() && !courseContent.en.trim()) {
        toast({ variant: 'destructive', title: t('quiz_ai_no_content_title'), description: t('quiz_ai_no_content_desc') });
        setIsAiQuizLoading(false);
        return;
    }

    try {
      const res = await fetch('/api/ai/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseContent, numQuestions: 10 }),
      });
  
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        console.error('AI Quiz API failed:', res.status, errBody);
        throw new Error(errBody?.detail || `Status ${res.status}`);
      }
  
      const result = await res.json();
      if (!result?.questions?.length) {
        throw new Error('No questions returned from AI');
      }
  
      form.setValue('quiz', result.questions);
      toast({
        title: t('quiz_ai_generate_success_title'),
        description: t('quiz_ai_generate_success_desc', {
          count: result.questions.length,
        }),
      });
    } catch (error) {
      console.error('AI Quiz Generation Error (client):', error);
      toast({
        variant: 'destructive',
        title: t('quiz_ai_generate_fail_title'),
        description: t('quiz_ai_generate_fail_desc'),
      });
    } finally {
      setIsAiQuizLoading(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <Tabs defaultValue="info" className="w-full">
            <TabsList className="grid w-full grid-cols-5 bg-muted/80 backdrop-blur-sm rounded-[14px]">
                <TabsTrigger value="info" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('course_info')}</TabsTrigger>
                <TabsTrigger value="modules" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('modules')}</TabsTrigger>
                <TabsTrigger value="quiz" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('quiz_tab_title')}</TabsTrigger>
                <TabsTrigger value="flow" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">Course Flow</TabsTrigger>
                <TabsTrigger value="settings" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('settings')}</TabsTrigger>
            </TabsList>
            <TabsContent value="info" className="mt-6">
                <div className="space-y-6">
                    <Tabs defaultValue="vi" className="w-full">
                        <TabsList className="grid w-full grid-cols-2 bg-muted/80 backdrop-blur-sm rounded-[14px]">
                            <TabsTrigger value="vi" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">Tiếng Việt</TabsTrigger>
                            <TabsTrigger value="en" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">English</TabsTrigger>
                        </TabsList>
                        <TabsContent value="vi" className="mt-4">
                            <div className="space-y-4">
                                <FormField
                                    control={form.control}
                                    name="title.vi"
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>{t('course_title')}</FormLabel>
                                        <FormControl>
                                            <Input placeholder={t('eg_intro_to_nextjs_vi')} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="description.vi"
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>{t('course_description')}</FormLabel>
                                        <FormControl>
                                            <RichTextEditor {...field} placeholder={t('describe_course_content_vi')} />
                                        </FormControl>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        </TabsContent>
                        <TabsContent value="en" className="mt-4">
                             <div className="space-y-4">
                                <FormField
                                    control={form.control}
                                    name="title.en"
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>Course Title</FormLabel>
                                        <FormControl>
                                            <Input placeholder={t('eg_intro_to_nextjs_en')} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="description.en"
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>Course Description</FormLabel>
                                        <FormControl>
                                            <RichTextEditor {...field} placeholder={t('describe_course_content_en')} />
                                        </FormControl>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        </TabsContent>
                    </Tabs>

                    <Separator />
                    
                    <FormField
                        control={form.control}
                        name="level"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>{t('level')}</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                <SelectTrigger>
                                    <SelectValue placeholder={t('select_course_level')} />
                                </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                <SelectItem value="beginner">{t('beginner_level')}</SelectItem>
                                <SelectItem value="intermediate">{t('intermediate_level')}</SelectItem>
                                <SelectItem value="advanced">{t('advanced_level')}</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormItem>
                        <FormLabel>{t('thumbnail_image')}</FormLabel>
                        <FormControl>
                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                onClick={() => thumbnailInputRef.current?.click()}
                                disabled={isLoading}
                            >
                                <ImageIcon className="mr-2 h-4 w-4" />
                                {thumbnailFile ? t('change_thumbnail') : t('upload_thumbnail')}
                            </Button>
                        </FormControl>
                        <Input
                            type="file"
                            ref={thumbnailInputRef}
                            className="hidden"
                            accept="image/*"
                            onChange={handleThumbnailSelect}
                            disabled={isLoading}
                        />
                        {thumbnailFile && <FormDescription>{t('selected_file', { fileName: thumbnailFile.name })}</FormDescription>}
                        {course?.thumbnailUrl && !thumbnailFile && <FormDescription>{t('current_thumbnail_uploaded')}</FormDescription>}
                    </FormItem>
                     <FormItem>
                        <FormLabel>{t('intro_video')}</FormLabel>
                        <FormControl>
                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                onClick={() => videoInputRef.current?.click()}
                                disabled={isLoading}
                            >
                                <Upload className="mr-2 h-4 w-4" />
                                {videoFile ? t('change_video') : t('upload_video')}
                            </Button>
                        </FormControl>
                        <Input
                            type="file"
                            ref={videoInputRef}
                            className="hidden"
                            accept="video/*"
                            onChange={handleVideoSelect}
                            disabled={isLoading}
                        />
                        {videoFile && <FormDescription>{t('selected_file', { fileName: videoFile.name })}</FormDescription>}
                        {course?.videoUrl && !videoFile && <FormDescription>{t('current_video_uploaded')}</FormDescription>}
                    </FormItem>
                </div>
            </TabsContent>
            <TabsContent value="modules" className="mt-6">
                 <div className="space-y-4">
                    <div>
                        <h3 className="text-lg font-medium">{t('course_modules')}</h3>
                        <p className="text-sm text-muted-foreground">{t('define_course_modules')}</p>
                    </div>
                    <Accordion type="multiple" className="w-full space-y-4" defaultValue={['item-0']}>
                        {fields.map((field, index) => {
                            const watchedTitle = form.watch(`modules.${index}.title`);
                            const displayTitle = typeof watchedTitle === 'object' 
                                ? watchedTitle[language] || watchedTitle.vi 
                                : watchedTitle;

                            return (
                               <AccordionItem value={`item-${index}`} key={field.id} className="border rounded-lg overflow-hidden">
                                   <div className="p-4 bg-muted/50 relative">
                                   <AccordionTrigger className="p-0 hover:no-underline flex items-center w-full">
                                       <div className="flex-1 text-left font-semibold">
                                           {t('module_title', { index: index + 1 })}: {displayTitle || t('new_module')}
                                       </div>
                                   </AccordionTrigger>
                                    <Button
                                           type="button"
                                           variant="ghost"
                                           size="icon"
                                           className="absolute top-2 right-2 h-8 w-8 z-10"
                                           onClick={(e) => {
                                               e.stopPropagation();
                                               if (fields.length > 1) remove(index);
                                               else toast({ variant: 'destructive', title: t('cannot_delete'), description: t('at_least_one_module') });
                                           }}
                                           disabled={isLoading}
                                       >
                                           <Trash2 className="h-4 w-4 text-destructive" />
                                       </Button>
                                   </div>
                                   <AccordionContent className="p-4 pt-2">
                                       <div className="space-y-4">
                                            <FormField
                                                control={form.control}
                                                name={`modules.${index}.type`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                    <FormLabel>{t('module_type')}</FormLabel>
                                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder={t('select_module_type')} />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            <SelectItem value="text"><Type className="inline-block mr-2 h-4 w-4" />{t('text')}</SelectItem>
                                                            <SelectItem value="videoUrl"><LinkIcon className="inline-block mr-2 h-4 w-4" />{t('video_url')}</SelectItem>
                                                            <SelectItem value="videoUpload"><Upload className="inline-block mr-2 h-4 w-4" />{t('upload_video')}</SelectItem>
                                                            <SelectItem value="file"><FileIcon className="inline-block mr-2 h-4 w-4" />{t('upload_file')}</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            
                                            {renderModuleContentInput(index)}
                                            
                                            <Separator />

                                           <Tabs defaultValue="vi" className="w-full pt-2">
                                                <TabsList className="grid w-full grid-cols-2 bg-muted/80 backdrop-blur-sm rounded-[14px]">
                                                    <TabsTrigger value="vi" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">Tiếng Việt</TabsTrigger>
                                                    <TabsTrigger value="en" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">English</TabsTrigger>
                                                </TabsList>
                                                <TabsContent value="vi" className="mt-4 space-y-4">
                                                    <FormField
                                                        control={form.control}
                                                        name={`modules.${index}.title.vi`}
                                                        render={({ field }) => (
                                                            <FormItem>
                                                            <FormLabel>{t('module_title_label')}</FormLabel>
                                                            <FormControl>
                                                                <Input placeholder={t('eg_getting_started')} {...field} disabled={isLoading} />
                                                            </FormControl>
                                                            <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                     <FormField
                                                        control={form.control}
                                                        name={`modules.${index}.transcript`}
                                                        render={({ field }) => (
                                                            <FormItem>
                                                            <FormLabel>{t('transcript_content')} (Tiếng Việt)</FormLabel>
                                                            <FormDescription>{t('transcript_desc')}</FormDescription>
                                                            <FormControl>
                                                                <RichTextEditor {...field} value={typeof field.value === 'object' && field.value ? (field.value as any).vi : (field.value || '')} onChange={(val: string) => field.onChange({ ...(typeof field.value === 'object' ? field.value : {}), vi: val })}/>
                                                            </FormControl>
                                                            <FormMessage />
                                                            </FormItem>
                                                        )}
                                                        />
                                                </TabsContent>
                                                <TabsContent value="en" className="mt-4 space-y-4">
                                                    <FormField
                                                        control={form.control}
                                                        name={`modules.${index}.title.en`}
                                                        render={({ field }) => (
                                                            <FormItem>
                                                            <FormLabel>Module Title</FormLabel>
                                                            <FormControl>
                                                                <Input placeholder="e.g., Getting Started" {...field} disabled={isLoading} />
                                                            </FormControl>
                                                            <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                     <FormField
                                                        control={form.control}
                                                        name={`modules.${index}.transcript`}
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel>Transcript Content (English)</FormLabel>
                                                                 <FormDescription>{t('transcript_desc')}</FormDescription>
                                                                <FormControl>
                                                                     <RichTextEditor {...field} value={typeof field.value === 'object' && field.value ? (field.value as any).en : ''} onChange={(val: string) => field.onChange({ ...(typeof field.value === 'object' ? field.value : {}), en: val })}/>
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                </TabsContent>
                                           </Tabs>
                                       </div>
                                   </AccordionContent>
                               </AccordionItem>
                           )
                        })}
                    </Accordion>
                    <FormMessage>{form.formState.errors.modules?.message}</FormMessage>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => append(defaultModule)}
                        disabled={isLoading}
                        >
                        <PlusCircle className="mr-2 h-4 w-4" />
                        {t('add_module')}
                    </Button>
                </div>
            </TabsContent>
            <TabsContent value="quiz" className="mt-6">
                <div className="p-4 border rounded-lg bg-background">
                    <QuizBuilder form={form} defaultQuestion={defaultQuestion} isAiQuizLoading={isAiQuizLoading} handleGenerateQuiz={handleGenerateQuiz}/>
                </div>
            </TabsContent>
            <TabsContent value="flow" className="mt-6">
                <CourseFlowBuilder form={form} />
            </TabsContent>
            <TabsContent value="settings" className="mt-6">
                <div className="space-y-6">
                    <FormField
                        control={form.control}
                        name="isPublic"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                                <div className="space-y-0.5">
                                    <FormLabel>{t('publish_course')}</FormLabel>
                                    <FormDescription>
                                       {t('publish_course_desc')}
                                    </FormDescription>
                                </div>
                                <FormControl>
                                    <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                        disabled={isLoading}
                                    />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                </div>
            </TabsContent>
        </Tabs>

        <Separator />
        
        {isLoading && <Progress value={uploadProgress * 100} className="w-full mt-2" />}

        <div className="flex items-center gap-4">
            <Button
            type="submit"
            disabled={isLoading}
            >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {course ? t('update_course') : t('create_course')}
            </Button>
            <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
                disabled={isLoading}
            >
                {t('cancel')}
            </Button>
        </div>
      </form>
    </Form>
  );
}


// A new sub-component for building the quiz
interface QuizBuilderProps {
    form: any; // Simplified for brevity, would be UseFormReturn<CourseFormValues>
    defaultQuestion: QuizQuestionValues;
    isAiQuizLoading: boolean;
    handleGenerateQuiz: () => void;
}

function QuizBuilder({ form, defaultQuestion, isAiQuizLoading, handleGenerateQuiz }: QuizBuilderProps) {
    const { t } = useTranslation();
    const { fields, append, remove, update } = useFieldArray({
        control: form.control,
        name: `quiz`
    });

    const addOption = (questionIndex: number) => {
        const options = form.getValues(`quiz.${questionIndex}.options`);
        update(questionIndex, { ...form.getValues(`quiz.${questionIndex}`), options: [...options, { vi: '', en: '' }] });
    };
    
    const removeOption = (questionIndex: number, optionIndex: number) => {
        const options = form.getValues(`quiz.${questionIndex}.options`);
        if (options.length > 2) {
            const newOptions = options.filter((_: any, i: number) => i !== optionIndex);
            update(questionIndex, { ...form.getValues(`quiz.${questionIndex}`), options: newOptions });
        }
    };

    return (
        <div className="space-y-4">
             <div className="flex justify-between items-center">
                <div>
                    <h3 className="text-lg font-medium">{t('final_quiz_title')}</h3>
                    <p className="text-sm text-muted-foreground">{t('final_quiz_desc')}</p>
                </div>
                 <Button type="button" size="sm" variant="outline" onClick={handleGenerateQuiz} disabled={isAiQuizLoading}>
                    {isAiQuizLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Sparkles className="mr-2 h-4 w-4" />}
                    {t('quiz_generate_with_ai')}
                 </Button>
             </div>
             {fields.length > 0 && fields.map((field, questionIndex) => (
                 <div key={field.id} className="p-4 border rounded-lg space-y-4 relative bg-muted/20">
                    <Tabs defaultValue="vi" className="w-full">
                        <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                            <TabsTrigger value="en">English</TabsTrigger>
                        </TabsList>
                        <TabsContent value="vi" className="mt-4 space-y-2">
                             <FormField
                                control={form.control}
                                name={`quiz.${questionIndex}.question.vi`}
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>{t('quiz_question_label', { index: questionIndex + 1 })} (VI)</FormLabel>
                                        <FormControl><Input {...field} placeholder="Nội dung câu hỏi..." /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormItem>
                                <FormLabel>{t('quiz_options_label')} (VI)</FormLabel>
                                <div className="space-y-2">
                                {(form.watch(`quiz.${questionIndex}.options`) as {vi: string, en: string}[]).map((_, optionIndex) => (
                                <div key={optionIndex} className="flex items-center gap-2">
                                    <FormField
                                        control={form.control}
                                        name={`quiz.${questionIndex}.correctAnswer`}
                                        render={({ field: radioField }) => (
                                        <FormControl>
                                                <input type="radio" {...radioField} onChange={() => radioField.onChange(optionIndex)} checked={radioField.value === optionIndex} className="form-radio h-4 w-4 text-primary focus:ring-primary"/>
                                        </FormControl>
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name={`quiz.${questionIndex}.options.${optionIndex}.vi`}
                                        render={({ field }) => (
                                            <FormControl><Input {...field} placeholder={`Lựa chọn ${optionIndex + 1}...`} /></FormControl>
                                        )}
                                    />
                                </div>
                                ))}
                                </div>
                            </FormItem>
                             <FormField
                                control={form.control}
                                name={`quiz.${questionIndex}.explanation.vi`}
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Lời giải thích (VI)</FormLabel>
                                        <FormControl><Textarea {...field} placeholder="Giải thích tại sao đáp án này đúng..." /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </TabsContent>
                        <TabsContent value="en" className="mt-4 space-y-2">
                             <FormField
                                control={form.control}
                                name={`quiz.${questionIndex}.question.en`}
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Question {questionIndex + 1} (EN)</FormLabel>
                                        <FormControl><Input {...field} placeholder="Question content..." /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormItem>
                                <FormLabel>Options (EN)</FormLabel>
                                <div className="space-y-2">
                                {(form.watch(`quiz.${questionIndex}.options`) as {vi: string, en: string}[]).map((_, optionIndex) => (
                                <div key={optionIndex} className="flex items-center gap-2">
                                     <div className="w-4 h-4 mr-2"></div>
                                    <FormField
                                        control={form.control}
                                        name={`quiz.${questionIndex}.options.${optionIndex}.en`}
                                        render={({ field }) => (
                                            <FormControl><Input {...field} placeholder={`Option ${optionIndex + 1}...`} /></FormControl>
                                        )}
                                    />
                                </div>
                                ))}
                                </div>
                            </FormItem>
                             <FormField
                                control={form.control}
                                name={`quiz.${questionIndex}.explanation.en`}
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Explanation (EN)</FormLabel>
                                        <FormControl><Textarea {...field} placeholder="Explain why this answer is correct..." /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </TabsContent>
                    </Tabs>
                    
                    <div className="flex justify-end pt-2">
                     <Button type="button" size="sm" variant="ghost" className="mt-2" onClick={() => addOption(questionIndex)}>
                        <PlusCircle className="mr-2 h-4 w-4" /> {t('quiz_add_option')}
                     </Button>
                    </div>

                    <Button type="button" variant="ghost" size="icon" className="absolute top-2 right-2 h-7 w-7" onClick={() => remove(questionIndex)}>
                        <Trash2 className="h-4 w-4" />
                    </Button>
                 </div>
             ))}
             <Button type="button" variant="outline" size="sm" onClick={() => append(defaultQuestion)}>
                <PlusCircle className="mr-2 h-4 w-4" /> {t('quiz_add_question')}
             </Button>
        </div>
    );
}

// Sub-component for Course Flow configuration
const CourseFlowBuilder = ({ form }: { form: any }) => {
    const { fields: beforeEnrollFields, append: appendBefore, remove: removeBefore, move: moveBefore } = useFieldArray({
      control: form.control,
      name: "courseFlow.beforeEnroll",
    });
  
    const { fields: afterLearningFields, append: appendAfter, remove: removeAfter, move: moveAfter } = useFieldArray({
      control: form.control,
      name: "courseFlow.afterLearning",
    });
  
    const [draggedItem, setDraggedItem] = useState<{ type: CourseFlowActionType } | null>(null);
    const [draggedFrom, setDraggedFrom] = useState<'library' | 'before' | 'after' | null>(null);
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

    const availableActions: { type: CourseFlowActionType; name: string; icon: React.ElementType, stage: 'before' | 'after' | 'both' }[] = [
        { type: 'quiz', name: 'Làm bài kiểm tra', icon: TestTube2, stage: 'before' },
        { type: 'approval', name: 'Chờ duyệt', icon: UserCheck, stage: 'before' },
        { type: 'videoSubmission', name: 'Nộp Video', icon: Workflow, stage: 'after' },
        { type: 'interview', name: 'Phỏng vấn', icon: Workflow, stage: 'after' },
    ];

    const handleDragStart = (e: DragEvent<HTMLDivElement>, item: { type: CourseFlowActionType }, from: 'library' | 'before' | 'after', index?: number) => {
        setDraggedItem(item);
        setDraggedFrom(from);
        setDraggedIndex(index ?? null);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.type);
    };

    const handleDrop = (targetList: 'before' | 'after') => {
        if (!draggedItem) return;

        // Remove from original list if it's not from the library
        if (draggedFrom === 'before' && draggedIndex !== null) {
            removeBefore(draggedIndex);
        } else if (draggedFrom === 'after' && draggedIndex !== null) {
            removeAfter(draggedIndex);
        }

        // Add to the new list
        const actionDefaults: any = { type: draggedItem.type };
        if (targetList === 'before') {
            appendBefore(actionDefaults);
        } else {
            appendAfter(actionDefaults);
        }
        
        setDraggedItem(null);
        setDraggedFrom(null);
        setDraggedIndex(null);
    };
    
    const onDragOver = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
    };

    const DraggableActionCard = ({ action, from, index }: { action: any, from: 'before' | 'after', index: number }) => {
        const actionMeta = availableActions.find(a => a.type === action.type)!;

        return (
            <div
                draggable
                onDragStart={(e) => handleDragStart(e, action, from, index)}
                className="flex items-start gap-4 rounded-md border bg-muted/30 p-4 relative cursor-grab active:cursor-grabbing"
            >
                <GripVertical className="h-5 w-5 mt-1 text-muted-foreground" />
                <div className="flex-1 space-y-2">
                    <p className="font-medium flex items-center gap-2">
                        <actionMeta.icon className="h-5 w-5 text-primary" />
                        {actionMeta.name}
                    </p>
                    <FormField
                        control={form.control}
                        name={`courseFlow.${from}.${index}.description`}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-xs">Mô tả/Hướng dẫn</FormLabel>
                                <FormControl>
                                    <Textarea {...field} placeholder={`Ví dụ: ${action.type === 'quiz' ? "Hoàn thành bài test tư duy đầu vào..." : "Hồ sơ của bạn sẽ được duyệt trong 24h..."}`} />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                    {action.type === 'quiz' && (
                        <FormField
                            control={form.control}
                            name={`courseFlow.${from}.${index}.quizId`}
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-xs">Quiz ID</FormLabel>
                                    <FormControl>
                                        <Input {...field} placeholder="Nhập ID của bài quiz..." />
                                    </FormControl>
                                </FormItem>
                            )}
                        />
                    )}
                     {action.type === 'videoSubmission' && (
                      <FormField
                        control={form.control}
                        name={`courseFlow.${from}.${index}.prompt`}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">Yêu cầu cho Video</FormLabel>
                            <FormControl>
                              <Textarea {...field} placeholder="Ví dụ: Quay video 3-5 phút, không cắt ghép, giới thiệu về..." />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    )}
                </div>
                <Button type="button" variant="ghost" size="icon" className="absolute top-2 right-2 h-7 w-7" onClick={() => from === 'before' ? removeBefore(index) : removeAfter(index)}>
                    <Trash2 className="h-4 w-4" />
                </Button>
            </div>
        )
    };
  
    return (
        <div className="space-y-6">
            <FormField
                control={form.control}
                name="courseFlow.isEnabled"
                render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                            <FormLabel className="text-base">Bật Luồng học tập tùy chỉnh</FormLabel>
                            <FormDescription>Bật tính năng này để tạo quy trình sàng lọc nhiều bước cho học viên.</FormDescription>
                        </div>
                        <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                    </FormItem>
                )}
            />

            {form.watch('courseFlow.isEnabled') && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="md:col-span-1 space-y-4">
                        <h4 className="font-semibold text-lg">Thư viện hành động</h4>
                        <div className="space-y-2">
                           {availableActions.map(action => (
                                <div 
                                    key={action.type}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, action, 'library')}
                                    className="flex items-center gap-3 p-3 border rounded-lg bg-background cursor-grab active:cursor-grabbing hover:bg-muted/50 transition-colors"
                                >
                                    <action.icon className="h-5 w-5 text-muted-foreground" />
                                    <span className="font-medium text-sm">{action.name}</span>
                                </div>
                           ))}
                        </div>
                    </div>

                    <div className="md:col-span-2 grid grid-cols-1 gap-6">
                         {/* Before Enroll Section */}
                        <div
                            onDrop={() => handleDrop('before')}
                            onDragOver={onDragOver}
                            className="space-y-4 rounded-lg border border-dashed p-4 min-h-[200px]"
                        >
                            <h4 className="font-semibold text-lg">Các bước trước khi đăng ký</h4>
                            <div className="space-y-4">
                                {beforeEnrollFields.map((field, index) => (
                                    <DraggableActionCard key={field.id} action={field} from="before" index={index} />
                                ))}
                                {beforeEnrollFields.length === 0 && <p className="text-sm text-muted-foreground text-center pt-10">Kéo hành động từ thư viện vào đây</p>}
                            </div>
                        </div>

                        {/* After Learning Section */}
                        <div 
                            onDrop={() => handleDrop('after')}
                            onDragOver={onDragOver}
                            className="space-y-4 rounded-lg border border-dashed p-4 min-h-[200px]"
                        >
                            <h4 className="font-semibold text-lg">Các bước sau khi học xong</h4>
                            <div className="space-y-4">
                                {afterLearningFields.map((field, index) => (
                                    <DraggableActionCard key={field.id} action={field} from="after" index={index} />
                                ))}
                                {afterLearningFields.length === 0 && <p className="text-sm text-muted-foreground text-center pt-10">Kéo hành động từ thư viện vào đây</p>}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

