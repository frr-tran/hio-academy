'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Send } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { addCourseComment } from '@/firebase/courses';

const commentSchema = z.object({
  content: z.string().min(1, 'Bình luận không được để trống').max(1000, 'Bình luận quá dài'),
});

type CommentFormValues = z.infer<typeof commentSchema>;

interface CommentFormProps {
  courseId: string;
  lessonSlug?: string | null;
  parentId?: string | null;
  onSubmitSuccess: () => void;
  replyToUserName?: string | null;
}

export function CommentForm({
  courseId,
  lessonSlug,
  parentId = null,
  onSubmitSuccess,
  replyToUserName,
}: CommentFormProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<CommentFormValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: {
      content: replyToUserName ? `@${replyToUserName} ` : '',
    },
  });

  async function onSubmit(values: CommentFormValues) {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Lỗi',
        description: 'Bạn phải đăng nhập để bình luận.',
      });
      return;
    }

    setIsLoading(true);
    try {
      await addCourseComment({
        courseId,
        userId: user.uid,
        userName: user.displayName || 'Anonymous',
        content: values.content,
        parentId,
        lessonSlug: lessonSlug ?? null,
      });
      form.reset({ content: '' });
      onSubmitSuccess();
    } catch (error) {
      console.error('Không thể gửi bình luận:', error);
      toast({
        variant: 'destructive',
        title: 'Lỗi',
        description: 'Không thể gửi bình luận của bạn. Vui lòng thử lại.',
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex items-start gap-4">
        <FormField
          control={form.control}
          name="content"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormControl>
                <Textarea
                  placeholder={parentId ? `Trả lời ${replyToUserName}...` : "Viết bình luận của bạn ở đây..."}
                  className="resize-none"
                  {...field}
                  autoFocus={!!parentId}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={isLoading} size="icon">
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          <span className="sr-only">Gửi</span>
        </Button>
      </form>
    </Form>
  );
}
