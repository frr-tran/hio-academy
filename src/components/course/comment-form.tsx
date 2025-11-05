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
import { useTranslation } from '@/hooks/use-translation';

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
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);
  
  const commentSchema = z.object({
    content: z.string().min(1, t('comment_not_empty')).max(1000, t('comment_too_long')),
  });

  type CommentFormValues = z.infer<typeof commentSchema>;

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
        title: t('error'),
        description: t('must_log_in_to_comment'),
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
        title: t('error'),
        description: t('comment_submit_error'),
      });
    } finally {
      setIsLoading(false);
    }
  }
  
  const placeholderText = parentId 
    ? t('reply_to_user', { userName: replyToUserName || '' })
    : t('write_your_comment_here');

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
                  placeholder={placeholderText}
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
          <span className="sr-only">{t('send')}</span>
        </Button>
      </form>
    </Form>
  );
}
