'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState } from 'react';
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
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2 } from 'lucide-react';
import { createAction, updateAction, Action } from '@/firebase/actions';

const actionFormSchema = z.object({
  name: z.string().min(3, { message: 'Tên phải có ít nhất 3 ký tự.' }),
  description: z.string().optional(),
  type: z.enum(['quiz', 'approval', 'videoSubmission', 'interview'], {
    required_error: "Bạn cần chọn một loại hành động.",
  }),
  defaultConfig: z.object({
    quizId: z.string().optional(),
    prompt: z.string().optional(),
    description: z.string().optional(),
  }).optional(),
});

type ActionFormValues = z.infer<typeof actionFormSchema>;

interface ActionFormProps {
  action?: Action;
}

export function ActionForm({ action }: ActionFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<ActionFormValues>({
    resolver: zodResolver(actionFormSchema),
    defaultValues: {
      name: action?.name || '',
      description: action?.description || '',
      type: action?.type || 'quiz',
      defaultConfig: action?.defaultConfig || { quizId: '', prompt: '', description: '' },
    },
  });

  const selectedType = form.watch('type');

  async function onSubmit(values: ActionFormValues) {
    if (!user) {
      toast({ variant: 'destructive', title: "Lỗi", description: "Bạn cần đăng nhập để thực hiện." });
      return;
    }
    setIsLoading(true);

    try {
      if (action) {
        await updateAction(action.id, values);
        toast({ title: "Thành công!", description: "Hành động đã được cập nhật." });
      } else {
        await createAction({
          ...values,
          createdBy: user.uid,
        });
        toast({ title: "Thành công!", description: "Hành động mới đã được tạo." });
      }
      router.push('/admin/actions');
      router.refresh();
    } catch (error) {
      console.error('Lỗi lưu hành động:', error);
      toast({ variant: 'destructive', title: 'Lưu thất bại', description: 'Đã có lỗi xảy ra.' });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tên hành động</FormLabel>
              <FormControl>
                <Input placeholder="Ví dụ: Bài test tư duy đầu vào" {...field} />
              </FormControl>
              <FormDescription>Tên này sẽ hiển thị trong thư viện hành động.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Mô tả</FormLabel>
              <FormControl>
                <Textarea placeholder="Mô tả mục đích và yêu cầu của hành động này..." {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Loại hành động</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn một loại" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="quiz">Làm bài kiểm tra</SelectItem>
                  <SelectItem value="approval">Chờ duyệt thủ công</SelectItem>
                  <SelectItem value="videoSubmission">Nộp Video</SelectItem>
                  <SelectItem value="interview">Phỏng vấn</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {selectedType === 'quiz' && (
             <FormField
                control={form.control}
                name="defaultConfig.quizId"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>ID Bài kiểm tra mặc định</FormLabel>
                        <FormControl>
                            <Input placeholder="Nhập ID của bài quiz..." {...field} />
                        </FormControl>
                        <FormDescription>ID này sẽ được tự động điền khi sử dụng hành động này.</FormDescription>
                        <FormMessage />
                    </FormItem>
                )}
            />
        )}

        {selectedType === 'videoSubmission' && (
             <FormField
                control={form.control}
                name="defaultConfig.prompt"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Yêu cầu cho Video mặc định</FormLabel>
                        <FormControl>
                            <Textarea placeholder="Ví dụ: Quay video 3-5 phút, không cắt ghép, giới thiệu về..." {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        )}

        {(selectedType === 'approval' || selectedType === 'interview') && (
            <FormField
                control={form.control}
                name="defaultConfig.description"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Mô tả / Hướng dẫn mặc định</FormLabel>
                        <FormControl>
                            <Textarea placeholder="Nhập hướng dẫn mặc định cho người dùng..." {...field} />
                        </FormControl>
                         <FormMessage />
                    </FormItem>
                )}
            />
        )}

        <div className="flex items-center gap-4">
            <Button type="submit" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {action ? "Cập nhật hành động" : "Tạo hành động"}
            </Button>
             <Button type="button" variant="outline" onClick={() => router.back()} disabled={isLoading}>
                Hủy
            </Button>
        </div>
      </form>
    </Form>
  );
}