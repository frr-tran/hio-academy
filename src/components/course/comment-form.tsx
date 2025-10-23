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

const commentSchema = z.object({
  text: z.string().min(1, 'Bình luận không được để trống').max(1000, 'Bình luận quá dài'),
});

type CommentFormValues = z.infer<typeof commentSchema>;

interface CommentFormProps {
  courseId: string;
  parentId?: string | null;
  onSubmitSuccess: () => void;
  submitAction: (data: {
    courseId: string;
    text: string;
    userId: string;
    userName: string;
    parentId: string | null;
  }) => Promise<any>;
}

export function CommentForm({
  courseId,
  parentId = null,
  onSubmitSuccess,
  submitAction,
}: CommentFormProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<CommentFormValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: {
      text: '',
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
      await submitAction({
        courseId,
        text: values.text,
        userId: user.uid,
        userName: user.displayName || 'Anonymous',
        parentId,
      });
      form.reset();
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
          name="text"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormControl>
                <Textarea
                  placeholder="Viết bình luận của bạn ở đây..."
                  className="resize-none"
                  {...field}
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
          <span className="sr-only">Gửi bình luận</span>
        </Button>
      </form>
    </Form>
  );
}
