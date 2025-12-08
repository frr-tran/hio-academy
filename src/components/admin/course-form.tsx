
'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useRef, useEffect } from 'react';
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
import { Loader2, Upload, PlusCircle, Trash2, File as FileIcon, Link as LinkIcon, Type, Image as ImageIcon, GripVertical } from 'lucide-react';
import { Progress } from '../ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { RichTextEditor } from '../ui/rich-text-editor';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useTranslation } from '@/hooks/use-translation';

const bilingualOptionalSchema = z.object({
    vi: z.string().optional(),
    en: z.string().optional(),
  }).optional();

const bilingualSchema = z.object({
    vi: z.string().min(1, { message: 'Nội dung tiếng Việt không được để trống.' }),
    en: z.string().min(1, { message: 'Nội dung tiếng Anh không được để trống.' }),
});

const moduleSchema = z.object({
    title: bilingualSchema,
    type: z.enum(['text', 'videoUrl', 'videoUpload', 'file']),
    content: z.string().optional(), // For 'text' type and 'videoUrl'
    transcript: z.union([
        z.string(),
        z.object({ vi: z.string(), en: z.string() })
    ]).nullable().optional(),
    fileUrl: z.string().optional(), // For 'videoUpload', 'file' types after upload
    file: z.any().optional(),
    fileName: z.string().optional(),
});


const courseFormSchema = z.object({
  title: bilingualSchema,
  description: bilingualSchema,
  level: z.enum(['beginner', 'intermediate', 'advanced'], {
    required_error: "Bạn cần chọn một cấp độ khóa học.",
  }),
  isPublic: z.boolean(),
  modules: z.array(moduleSchema).min(1, { message: "Khóa học phải có ít nhất một mô-đun."}),
});

type CourseFormValues = z.infer<typeof courseFormSchema>;

interface CourseFormProps {
  course?: Course;
}

export function CourseForm({ course }: CourseFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { user, role } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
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
  
  const getBilingualTranscriptDefault = (field: any) => {
    if (typeof field === 'object' && field !== null && ('vi' in field || 'en' in field)) {
        return { vi: field.vi || '', en: field.en || ''};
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
    },
  });

  const { fields, append, remove, update, move } = useFieldArray({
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
        });
    } else {
        form.reset({
            title: { vi: '', en: '' },
            description: { vi: '', en: '' },
            level: 'beginner',
            isPublic: false,
            modules: [defaultModule],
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

        // --- Stage 1: Main course video and thumbnail ---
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

        // --- Stage 2: Module files ---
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
        const courseData: Partial<Omit<Course, 'id' | 'createdAt' | 'updatedAt'>> = {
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
        const courseData: Omit<Course, 'id' | 'createdAt' | 'updatedAt'> = {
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
                    name={`modules.${index}.content`} // Use content to store the URL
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


  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <Tabs defaultValue="info" className="w-full">
            <TabsList className="grid w-full grid-cols-3 bg-muted/80 backdrop-blur-sm rounded-[14px]">
                <TabsTrigger value="info" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('course_info')}</TabsTrigger>
                <TabsTrigger value="modules" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('modules')}</TabsTrigger>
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
                                                                <RichTextEditor {...field} value={typeof field.value === 'object' && field.value ? field.value.vi : (field.value || '')} onChange={(val: string) => field.onChange({ ...(typeof field.value === 'object' ? field.value : {}), vi: val })}/>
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
                                                                     <RichTextEditor {...field} value={typeof field.value === 'object' && field.value ? field.value.en : ''} onChange={(val: string) => field.onChange({ ...(typeof field.value === 'object' ? field.value : {}), en: val })}/>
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
