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
import { createCourse, updateCourse, uploadVideo, Course } from '@/lib/firebase/courses';
import { Loader2, Upload, PlusCircle, Trash2 } from 'lucide-react';
import { Progress } from '../ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const moduleSchema = z.object({
    title: z.string().min(3, { message: 'Module title must be at least 3 characters.' }),
    description: z.string().min(10, { message: 'Module description must be at least 10 characters.' }),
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
  const [isLoading, setIsLoading] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<CourseFormValues>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: {
      title: course?.title || '',
      description: course?.description || '',
      level: course?.level || 'beginner',
      status: course?.status || 'draft',
      isPublic: course?.isPublic === undefined ? true : course.isPublic,
      modules: course?.modules || [{ title: '', description: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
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
            modules: course.modules && course.modules.length > 0 ? course.modules : [{ title: '', description: '' }],
        });
    }
    setVideoFile(null);
    setUploadProgress(0);
  }, [course, form]);
  
  const handleVideoSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setVideoFile(file);
    }
  };

  async function onSubmit(values: CourseFormValues) {
    setIsLoading(true);
    setUploadProgress(0);

    let videoUrl = course?.videoUrl;

    try {
      if (videoFile) {
        videoUrl = await uploadVideo(videoFile, (progress) => {
          setUploadProgress(progress);
        });
      }

      const courseData = { ...values, videoUrl };

      if (course) {
        await updateCourse(course.id, courseData);
        toast({
          title: 'Course Updated!',
          description: 'The course has been successfully updated.',
        });
      } else {
        await createCourse(courseData);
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
                                    name={`modules.${index}.description`}
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>Module {index + 1} Description</FormLabel>
                                        <FormControl>
                                            <Textarea placeholder="Describe this module." {...field} disabled={isLoading} />
                                        </FormControl>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        ))}
                        <FormMessage>{form.formState.errors.modules?.message}</FormMessage>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => append({ title: '', description: '' })}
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
