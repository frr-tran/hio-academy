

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

const moduleSchema = z.object({
    title: z.string().min(3, { message: 'Tiêu đề mô-đun phải có ít nhất 3 ký tự.' }),
    type: z.enum(['text', 'videoUrl', 'videoUpload', 'file']),
    content: z.string().optional(), // For 'text' type and 'videoUrl'
    transcript: z.string().optional(), // For text description of any module type
    fileUrl: z.string().optional(), // For 'videoUpload', 'file' types after upload
    file: z.any().optional(),
    fileName: z.string().optional(),
});

const bilingualSchema = z.object({
    vi: z.string().min(1, { message: 'Nội dung tiếng Việt không được để trống.' }),
    en: z.string().min(1, { message: 'Nội dung tiếng Anh không được để trống.' }),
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
  const [moduleUploadProgress, setModuleUploadProgress] = useState<Record<number, number>>({});
  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  const defaultModule: z.infer<typeof moduleSchema> = {
    title: '',
    type: 'text',
    content: '',
    transcript: '',
  };

  const getBilingualDefault = (field: any) => {
    if (typeof field === 'object' && field.vi && field.en) {
        return field;
    }
    if (typeof field === 'string') {
        return { vi: field, en: field };
    }
    return { vi: '', en: '' };
  }

  const form = useForm<CourseFormValues>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: {
      title: getBilingualDefault(course?.title),
      description: getBilingualDefault(course?.description),
      level: course?.level || 'beginner',
      isPublic: course?.isPublic === undefined ? false : course.isPublic,
      modules: course?.modules.map(m => ({...m, file: undefined})) || [defaultModule],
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
            modules: course.modules && course.modules.length > 0 ? course.modules.map(m => ({...m, file: undefined})) : [defaultModule],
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
    setModuleUploadProgress({});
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
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Bạn phải đăng nhập để tạo hoặc cập nhật khóa học.'});
        return;
    }
    setIsLoading(true);
    setUploadProgress(0);
    setModuleUploadProgress({});

    try {
      let videoUrl = course?.videoUrl;
      let thumbnailUrl = course?.thumbnailUrl;

      // The logic for progress can be simplified if uploads are sequential
      let currentProgress = 0;
      const progressIncrement = 50 / (videoFile && thumbnailFile ? 2 : 1);

      if (videoFile) {
        videoUrl = await uploadVideo(videoFile, (p) => {
            setUploadProgress(currentProgress + (p * 0.5));
        });
        currentProgress += 50;
      }

      if (thumbnailFile) {
        thumbnailUrl = await uploadThumbnail(thumbnailFile, (p) => {
            setUploadProgress(currentProgress + (p * 0.5));
        });
      }

      const processedModules: Module[] = [];
        for(let i=0; i < values.modules.length; i++) {
            const module = values.modules[i];
            let finalFileUrl: string | null = module.fileUrl || null;

            if ((module.type === 'videoUpload' || module.type === 'file') && module.file) {
                finalFileUrl = await uploadModuleFile(module.file, (progress) => {
                    setModuleUploadProgress(prev => ({ ...prev, [i]: progress }));
                });
            } else if (module.type === 'videoUrl') {
                finalFileUrl = module.content || null; // Use content field for URL
            }

            const newModule: Module = {
                title: module.title,
                type: module.type,
                content: module.type === 'text' ? (module.content || '') : '',
                transcript: module.transcript || null,
                fileUrl: finalFileUrl,
                fileName: module.fileName ?? null,
            };

            processedModules.push(newModule);
        }

      const status = values.isPublic ? 'published' : 'draft';

      if (course) {
        const courseData: Partial<Omit<Course, 'id' | 'createdAt' | 'updatedAt'>> = {
            ...values,
            status,
            videoUrl: videoUrl,
            thumbnailUrl: thumbnailUrl,
            modules: processedModules,
        };

        await updateCourse(course.id, courseData);
        toast({
          title: 'Đã cập nhật khóa học!',
          description: 'Khóa học đã được cập nhật thành công.',
        });
      } else {
        const courseData: Omit<Course, 'id' | 'createdAt' | 'updatedAt'> = {
            ...values,
            status,
            videoUrl: videoUrl,
            thumbnailUrl: thumbnailUrl,
            modules: processedModules,
            createdBy: user.uid,
            averageRating: 0,
            ratingCount: 0,
        };
        await createCourse(courseData);
        toast({
          title: 'Đã tạo khóa học!',
          description: 'Khóa học mới đã được tạo thành công.',
        });
      }
      router.push('/admin/courses');
    } catch (error: any) {
      console.error('Lỗi gửi khóa học:', error);
      toast({
        variant: 'destructive',
        title: 'Gửi thất bại',
        description: 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.',
      });
    } finally {
      setIsLoading(false);
      setUploadProgress(0);
      setModuleUploadProgress({});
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
                            <FormLabel>Nội dung chính</FormLabel>
                            <FormControl>
                                <RichTextEditor {...field} />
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
                            <FormLabel>URL Video</FormLabel>
                            <FormControl>
                                <Input placeholder="https://example.com/video.mp4" {...field} value={field.value || ''} disabled={isLoading} />
                            </FormControl>
                            <FormDescription>Dán URL video công khai vào đây.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            );
        case 'videoUpload':
        case 'file':
             return (
                <FormItem>
                    <FormLabel>{moduleType === 'videoUpload' ? 'Tệp video' : 'Tệp'}</FormLabel>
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
                        {currentModule.fileName ? 'Thay đổi tệp' : 'Tải tệp lên'}
                    </Button>
                    {(currentModule.fileName) && <FormDescription>Tệp đã chọn: {currentModule.fileName}</FormDescription>}
                    {currentModule.fileUrl && !currentModule.file && <FormDescription>Tệp hiện tại đã được tải lên. Tải lên tệp mới để thay thế.</FormDescription>}
                    {moduleUploadProgress[index] > 0 && <Progress value={moduleUploadProgress[index]} className="w-full mt-2" />}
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
            <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="info">Thông tin khóa học</TabsTrigger>
                <TabsTrigger value="modules">Các mô-đun</TabsTrigger>
                <TabsTrigger value="settings">Cài đặt</TabsTrigger>
            </TabsList>
            <TabsContent value="info" className="mt-6">
                <div className="space-y-6">
                    <Tabs defaultValue="vi" className="w-full">
                        <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                            <TabsTrigger value="en">English</TabsTrigger>
                        </TabsList>
                        <TabsContent value="vi" className="mt-4">
                            <div className="space-y-4">
                                <FormField
                                    control={form.control}
                                    name="title.vi"
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>Tiêu đề khóa học</FormLabel>
                                        <FormControl>
                                            <Input placeholder="ví dụ: Giới thiệu về Next.js" {...field} />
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
                                        <FormLabel>Mô tả khóa học</FormLabel>
                                        <FormControl>
                                            <RichTextEditor {...field} />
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
                                            <Input placeholder="e.g., Introduction to Next.js" {...field} />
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
                                            <RichTextEditor {...field} placeholder="Describe the course content..." />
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
                            <FormLabel>Cấp độ</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                <SelectTrigger>
                                    <SelectValue placeholder="Chọn một cấp độ khóa học" />
                                </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                <SelectItem value="beginner">Sơ cấp</SelectItem>
                                <SelectItem value="intermediate">Trung cấp</SelectItem>
                                <SelectItem value="advanced">Nâng cao</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormItem>
                        <FormLabel>Ảnh thumbnail khóa học</FormLabel>
                        <FormControl>
                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                onClick={() => thumbnailInputRef.current?.click()}
                                disabled={isLoading}
                            >
                                <ImageIcon className="mr-2 h-4 w-4" />
                                {thumbnailFile ? 'Thay đổi ảnh thumbnail' : 'Tải ảnh thumbnail lên'}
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
                        {thumbnailFile && <FormDescription>Tệp đã chọn: {thumbnailFile.name}</FormDescription>}
                        {course?.thumbnailUrl && !thumbnailFile && <FormDescription>Thumbnail hiện tại đã được tải lên. Tải lên ảnh mới để thay thế.</FormDescription>}
                    </FormItem>
                     <FormItem>
                        <FormLabel>Video giới thiệu khóa học</FormLabel>
                        <FormControl>
                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                onClick={() => videoInputRef.current?.click()}
                                disabled={isLoading}
                            >
                                <Upload className="mr-2 h-4 w-4" />
                                {videoFile ? 'Thay đổi video' : 'Tải video lên'}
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
                        {videoFile && <FormDescription>Tệp đã chọn: {videoFile.name}</FormDescription>}
                        {course?.videoUrl && !videoFile && <FormDescription>Video hiện tại đã được tải lên. Tải lên video mới để thay thế.</FormDescription>}
                        {uploadProgress > 0 && <Progress value={uploadProgress} className="w-full mt-2" />}
                    </FormItem>
                </div>
            </TabsContent>
            <TabsContent value="modules" className="mt-6">
                 <div className="space-y-4">
                    <div>
                        <h3 className="text-lg font-medium">Các mô-đun khóa học</h3>
                        <p className="text-sm text-muted-foreground">Xác định các mô-đun cho khóa học này.</p>
                    </div>
                    <Accordion type="multiple" className="w-full space-y-4" defaultValue={['item-0']}>
                        {fields.map((field, index) => (
                           <AccordionItem value={`item-${index}`} key={field.id} className="border rounded-lg overflow-hidden">
                                <div className="p-4 bg-muted/50 relative">
                                <AccordionTrigger className="p-0 hover:no-underline flex items-center w-full">
                                    <div className="flex-1 text-left font-semibold">
                                        Mô-đun {index + 1}: {form.watch(`modules.${index}.title`) || 'Mô-đun mới'}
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
                                            else toast({ variant: 'destructive', title: 'Không thể xóa', description: 'Khóa học phải có ít nhất một mô-đun.' });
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
                                            name={`modules.${index}.title`}
                                            render={({ field }) => (
                                                <FormItem>
                                                <FormLabel>Tiêu đề mô-đun</FormLabel>
                                                <FormControl>
                                                    <Input placeholder="ví dụ: Bắt đầu" {...field} disabled={isLoading} />
                                                </FormControl>
                                                <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name={`modules.${index}.type`}
                                            render={({ field }) => (
                                                <FormItem>
                                                <FormLabel>Loại mô-đun</FormLabel>
                                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Chọn một loại mô-đun" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="text"><Type className="inline-block mr-2 h-4 w-4" />Văn bản</SelectItem>
                                                        <SelectItem value="videoUrl"><LinkIcon className="inline-block mr-2 h-4 w-4" />URL Video</SelectItem>
                                                        <SelectItem value="videoUpload"><Upload className="inline-block mr-2 h-4 w-4" />Tải video lên</SelectItem>
                                                        <SelectItem value="file"><FileIcon className="inline-block mr-2 h-4 w-4" />Tải tệp lên</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                                </FormItem>
                                            )}
                                        />

                                        {renderModuleContentInput(index)}

                                        <FormField
                                            control={form.control}
                                            name={`modules.${index}.transcript`}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Nội dung văn bản (Transcript)</FormLabel>
                                                    <FormDescription>
                                                        Nhập nội dung văn bản của bài học tại đây. Nội dung này sẽ được AI sử dụng để tóm tắt, ngay cả đối với các mô-đun video/tệp.
                                                    </FormDescription>
                                                    <FormControl>
                                                        <RichTextEditor {...field} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                   </div>
                               </AccordionContent>
                           </AccordionItem>
                        ))}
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
                        Thêm mô-đun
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
                                    <FormLabel>Xuất bản khóa học</FormLabel>
                                    <FormDescription>
                                       Sau khi xuất bản, khóa học sẽ hiển thị cho tất cả người dùng. Nếu không, nó sẽ là bản nháp.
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

        <div className="flex items-center gap-4">
            <Button
            type="submit"
            disabled={isLoading}
            >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {course ? 'Cập nhật khóa học' : 'Tạo khóa học'}
            </Button>
            <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
                disabled={isLoading}
            >
                Hủy
            </Button>
        </div>
      </form>
    </Form>
  );
}
