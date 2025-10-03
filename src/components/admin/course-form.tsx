'use client';

import { useForm, useFieldArray, useFormContext, Control } from 'react-hook-form';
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
import { Textarea } from '@/components/ui/textarea';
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
import { createCourse, updateCourse, uploadVideo, uploadModuleFile, Course, Module, QuizQuestion } from '@/lib/firebase/courses';
import { Loader2, Upload, PlusCircle, Trash2, File as FileIcon, Link as LinkIcon, Type, HelpCircle, GripVertical } from 'lucide-react';
import { Progress } from '../ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Label } from '../ui/label';

const questionSchema = z.object({
    question: z.string().min(1, "Question text cannot be empty."),
    options: z.array(z.string().min(1, "Option text cannot be empty.")).min(2, "Must have at least 2 options."),
    correctAnswer: z.number().min(0, "You must select a correct answer."),
});

const moduleSchema = z.object({
    title: z.string().min(3, { message: 'Module title must be at least 3 characters.' }),
    type: z.enum(['text', 'videoUrl', 'videoUpload', 'file', 'quiz']),
    content: z.string().optional(),
    file: z.any().optional(),
    fileUrl: z.string().optional(),
    fileName: z.string().optional(),
    questions: z.array(questionSchema).optional(),
});

const courseFormSchema = z.object({
  title: z.string().min(3, { message: 'Title must be at least 3 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  level: z.enum(['beginner', 'intermediate', 'advanced'], {
    required_error: "You need to select a course level.",
  }),
  status: z.enum(['draft', 'published']),
  isPublic: z.boolean(),
  modules: z.array(moduleSchema).min(1, { message: "Course must have at least one module."}),
});

type CourseFormValues = z.infer<typeof courseFormSchema>;

interface CourseFormProps {
  course?: Course;
}

export function CourseForm({ course }: CourseFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [moduleUploadProgress, setModuleUploadProgress] = useState<Record<number, number>>({});
  const videoInputRef = useRef<HTMLInputElement>(null);

  const defaultModule: z.infer<typeof moduleSchema> = { 
    title: '', 
    type: 'text', 
    content: ''
  };

  const form = useForm<CourseFormValues>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: {
      title: course?.title || '',
      description: course?.description || '',
      level: course?.level || 'beginner',
      status: course?.status || 'draft',
      isPublic: course?.isPublic === undefined ? true : course.isPublic,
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
            title: course.title || '',
            description: course.description || '',
            level: course.level || 'beginner',
            status: course.status || 'draft',
            isPublic: course.isPublic === undefined ? true : course.isPublic,
            modules: course.modules && course.modules.length > 0 ? course.modules.map(m => ({...m, file: undefined, questions: m.questions || []})) : [defaultModule],
        });
    } else {
        form.reset({
            title: '',
            description: '',
            level: 'beginner',
            status: 'draft',
            isPublic: true,
            modules: [defaultModule],
        });
    }
    setVideoFile(null);
    setUploadProgress(0);
    setModuleUploadProgress({});
  }, [course, form]);
  
  const handleVideoSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setVideoFile(file);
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
        toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to create or update a course.'});
        return;
    }
    setIsLoading(true);
    setUploadProgress(0);
    setModuleUploadProgress({});

    try {
      let videoUrl = course?.videoUrl;
      if (videoFile) {
        videoUrl = await uploadVideo(videoFile, setUploadProgress);
      }
      
      const processedModules: Module[] = [];
      for(let i=0; i < values.modules.length; i++) {
        const module = values.modules[i];
        let fileUrl = module.fileUrl;
        
        if ( (module.type === 'videoUpload' || module.type === 'file') && module.file) {
          fileUrl = await uploadModuleFile(module.file, (progress) => {
            setModuleUploadProgress(prev => ({ ...prev, [i]: progress }));
          });
        }
        
        const newModule: Module = {
          title: module.title,
          type: module.type,
          content: module.content || '',
          fileUrl: fileUrl,
          fileName: module.fileName,
          questions: module.questions,
        };

        processedModules.push(newModule);
      }

      const courseData = { ...values, videoUrl, modules: processedModules, createdBy: course?.createdBy ?? user.uid };

      if (course) {
        await updateCourse(course.id, courseData);
        toast({
          title: 'Course Updated!',
          description: 'The course has been successfully updated.',
        });
      } else {
        await createCourse(courseData, user.uid);
        toast({
          title: 'Course Created!',
          description: 'The new course has been successfully created.',
        });
      }
      router.push('/admin/courses');
    } catch (error: any) {
      console.error('Course submission error:', error);
      toast({
        variant: 'destructive',
        title: 'Submission Failed',
        description: 'An unexpected error occurred. Please try again.',
      });
    } finally {
      setIsLoading(false);
      setUploadProgress(0);
      setModuleUploadProgress({});
    }
  }

  function QuestionFieldArray({ moduleIndex }: { moduleIndex: number }) {
    const { fields, append, remove } = useFieldArray({
      control: form.control,
      name: `modules.${moduleIndex}.questions`,
    });
  
    const addQuestion = () => {
      append({
        question: '',
        options: ['', ''],
        correctAnswer: 0,
      });
    };
  
    return (
      <div className="space-y-4">
        {fields.map((field, questionIndex) => (
          <div key={field.id} className="rounded-md border bg-muted/50 p-4 space-y-3 relative">
             <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-2 right-2 h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => remove(questionIndex)}
                disabled={isLoading}
            >
                <Trash2 className="h-4 w-4" />
            </Button>

            <FormField
                control={form.control}
                name={`modules.${moduleIndex}.questions.${questionIndex}.question`}
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Question {questionIndex + 1}</FormLabel>
                        <FormControl>
                            <Input placeholder="What is Next.js?" {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            
            <FormField
              control={form.control}
              name={`modules.${moduleIndex}.questions.${questionIndex}.correctAnswer`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Answers</FormLabel>
                  <FormDescription>Select the correct answer.</FormDescription>
                    <OptionsFieldArray 
                        moduleIndex={moduleIndex} 
                        questionIndex={questionIndex} 
                        control={form.control}
                    />
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={addQuestion}>
          <PlusCircle className="mr-2 h-4 w-4" /> Add Question
        </Button>
      </div>
    );
  }
  
  function OptionsFieldArray({ 
      moduleIndex, 
      questionIndex,
      control
    }: { 
        moduleIndex: number; 
        questionIndex: number;
        control: Control<CourseFormValues>;
    }) {
    const { fields, append, remove } = useFieldArray({
      control,
      name: `modules.${moduleIndex}.questions.${questionIndex}.options`,
    });

    const { getValues, setValue } = useFormContext();
    const correctAnswerValue = getValues(`modules.${moduleIndex}.questions.${questionIndex}.correctAnswer`);
  
    return (
        <div className="space-y-3">
            <RadioGroup
                onValueChange={(val) => setValue(`modules.${moduleIndex}.questions.${questionIndex}.correctAnswer`, parseInt(val))}
                defaultValue={String(correctAnswerValue)}
                className="space-y-2"
            >
                {fields.map((field, optionIndex) => (
                    <div key={field.id} className="flex items-center gap-2">
                        <RadioGroupItem value={String(optionIndex)} id={`m${moduleIndex}-q${questionIndex}-o${optionIndex}`}/>
                         <Label htmlFor={`m${moduleIndex}-q${questionIndex}-o${optionIndex}`} className="flex-grow">
                            <FormField
                                control={control}
                                name={`modules.${moduleIndex}.questions.${questionIndex}.options.${optionIndex}`}
                                render={({ field: inputField }) => (
                                    <FormItem>
                                        <FormControl>
                                            <Input placeholder={`Option ${optionIndex + 1}`} {...inputField} />
                                        </FormControl>
                                    </FormItem>
                                )}
                            />
                        </Label>
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={() => remove(optionIndex)} disabled={fields.length <= 2}>
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </div>
                ))}
            </RadioGroup>
            <Button type="button" variant="link" size="sm" className="pl-0" onClick={() => append('')}>
                Add Option
            </Button>
        </div>
    );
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
                            <FormLabel>Content</FormLabel>
                            <FormControl>
                                <Textarea placeholder="Module content..." {...field} disabled={isLoading} />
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
                            <FormLabel>Video URL</FormLabel>
                            <FormControl>
                                <Input placeholder="https://example.com/video.mp4" {...field} disabled={isLoading} />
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
                    <FormLabel>{moduleType === 'videoUpload' ? 'Video File' : 'File'}</FormLabel>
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
                        {currentModule.fileName ? 'Change File' : 'Upload File'}
                    </Button>
                    {(currentModule.fileName) && <FormDescription>Selected file: {currentModule.fileName}</FormDescription>}
                    {currentModule.fileUrl && !currentModule.file && <FormDescription>Current file uploaded. Upload a new one to replace it.</FormDescription>}
                    {moduleUploadProgress[index] > 0 && <Progress value={moduleUploadProgress[index]} className="w-full mt-2" />}
                    <FormMessage>{form.formState.errors.modules?.[index]?.file?.message as string}</FormMessage>
                </FormItem>
            );
        case 'quiz':
            return <QuestionFieldArray moduleIndex={index} />;
        default:
            return null;
    }
  }


  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <Tabs defaultValue="info" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="info">Course Information</TabsTrigger>
                <TabsTrigger value="modules">Modules</TabsTrigger>
                <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>
            <TabsContent value="info" className="mt-6">
                <div className="space-y-6">
                    <FormField
                        control={form.control}
                        name="title"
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
                        name="description"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>Course Description</FormLabel>
                            <FormControl>
                                <Textarea
                                placeholder="Describe the course content, goals, and target audience."
                                rows={5}
                                {...field}
                                />
                            </FormControl>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="level"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>Level</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select a course level" />
                                </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                <SelectItem value="beginner">Beginner</SelectItem>
                                <SelectItem value="intermediate">Intermediate</SelectItem>
                                <SelectItem value="advanced">Advanced</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormItem>
                        <FormLabel>Course Video</FormLabel>
                        <FormControl>
                            <Button 
                                type="button" 
                                variant="outline" 
                                className="w-full" 
                                onClick={() => videoInputRef.current?.click()}
                                disabled={isLoading}
                            >
                                <Upload className="mr-2 h-4 w-4" />
                                {videoFile ? 'Change Video' : 'Upload Video'}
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
                        {videoFile && <FormDescription>Selected file: {videoFile.name}</FormDescription>}
                        {course?.videoUrl && !videoFile && <FormDescription>Current video uploaded. Upload a new one to replace it.</FormDescription>}
                        {uploadProgress > 0 && <Progress value={uploadProgress} className="w-full mt-2" />}
                    </FormItem>
                </div>
            </TabsContent>
            <TabsContent value="modules" className="mt-6">
                 <div className="space-y-6">
                    <div>
                        <h3 className="text-lg font-medium">Course Modules</h3>
                        <p className="text-sm text-muted-foreground">Define the modules for this course.</p>
                    </div>
                    <div className="space-y-4">
                        {fields.map((field, index) => (
                            <div key={field.id} className="rounded-lg border p-4 space-y-4 relative">
                                <Button
                                    type="button"
                                    variant="destructive"
                                    size="icon"
                                    className="absolute -top-3 -right-3 h-7 w-7"
                                    onClick={() => remove(index)}
                                    disabled={fields.length <= 1 || isLoading}
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                                <FormField
                                    control={form.control}
                                    name={`modules.${index}.title`}
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>Module {index + 1} Title</FormLabel>
                                        <FormControl>
                                            <Input placeholder="e.g., Getting Started" {...field} disabled={isLoading} />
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
                                        <FormLabel>Module Type</FormLabel>
                                        <Select onValueChange={(value) => {
                                            const currentModule = form.getValues(`modules.${index}`);
                                            const newModule = { ...currentModule, type: value, questions: value === 'quiz' ? currentModule.questions || [] : undefined };
                                            update(index, newModule);
                                            field.onChange(value);
                                        }} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select a module type" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="text"><Type className="inline-block mr-2 h-4 w-4" />Text</SelectItem>
                                                <SelectItem value="videoUrl"><LinkIcon className="inline-block mr-2 h-4 w-4" />Video URL</SelectItem>
                                                <SelectItem value="videoUpload"><Upload className="inline-block mr-2 h-4 w-4" />Video Upload</SelectItem>
                                                <SelectItem value="file"><FileIcon className="inline-block mr-2 h-4 w-4" />File Upload</SelectItem>
                                                <SelectItem value="quiz"><HelpCircle className="inline-block mr-2 h-4 w-4" />Quiz</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                {renderModuleContentInput(index)}
                            </div>
                        ))}
                        <FormMessage>{form.formState.errors.modules?.message}</FormMessage>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => append(defaultModule)}
                        disabled={isLoading}
                        >
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Add Module
                    </Button>
                </div>
            </TabsContent>
            <TabsContent value="settings" className="mt-6">
                <div className="space-y-6">
                    <FormField
                        control={form.control}
                        name="status"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>Status</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isLoading}>
                                <FormControl>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select status" />
                                </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                <SelectItem value="draft">Draft</SelectItem>
                                <SelectItem value="published">Published</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                            </FormItem>
                        )}
                        />
                    <FormField
                        control={form.control}
                        name="isPublic"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                                <div className="space-y-0.5">
                                    <FormLabel>Make Public</FormLabel>
                                    <FormDescription>
                                        Should this course be visible to all users?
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
            {course ? 'Update Course' : 'Create Course'}
            </Button>
            <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
                disabled={isLoading}
            >
                Cancel
            </Button>
        </div>
      </form>
    </Form>
  );
}
