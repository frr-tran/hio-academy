'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useRef, useEffect } from 'react';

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
import { useToast } from '@/hooks/use-toast';
import { createCourse, updateCourse, uploadVideo, Course } from '@/lib/firebase/courses';
import { Loader2, Upload } from 'lucide-react';
import { Progress } from '../ui/progress';

const courseFormSchema = z.object({
  title: z.string().min(3, { message: 'Title must be at least 3 characters.' }),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  level: z.enum(['beginner', 'intermediate', 'advanced'], {
    required_error: "You need to select a course level.",
  }),
});

type CourseFormValues = z.infer<typeof courseFormSchema>;

interface CourseFormProps {
  course?: Course;
  onFormSubmit: () => void;
}

export function CourseForm({ course, onFormSubmit }: CourseFormProps) {
  const { toast } = useToast();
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
    },
  });

  useEffect(() => {
    form.reset({
      title: course?.title || '',
      description: course?.description || '',
      level: course?.level || 'beginner',
    });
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
        // Simulate upload progress
        setUploadProgress(50);
        videoUrl = await uploadVideo(videoFile);
        setUploadProgress(100);
      }

      if (course) {
        // Update existing course
        await updateCourse(course.id, { ...values, videoUrl });
        toast({
          title: 'Course Updated!',
          description: 'The course has been successfully updated.',
        });
      } else {
        // Create new course
        await createCourse({ ...values, videoUrl });
        toast({
          title: 'Course Created!',
          description: 'The new course has been successfully created.',
        });
      }
      onFormSubmit();
      form.reset();
      setVideoFile(null);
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
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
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
            />
            {videoFile && <FormDescription>Selected file: {videoFile.name}</FormDescription>}
            {course?.videoUrl && !videoFile && <FormDescription>Current video uploaded. Upload a new one to replace it.</FormDescription>}
            {uploadProgress > 0 && <Progress value={uploadProgress} className="w-full mt-2" />}
        </FormItem>

        <Button
          type="submit"
          className="w-full"
          disabled={isLoading}
        >
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {course ? 'Update Course' : 'Create Course'}
        </Button>
      </form>
    </Form>
  );
}
