'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, PlusCircle, Trash2, GripVertical, FileQuestion, UserCheck } from 'lucide-react';
import { Separator } from '../ui/separator';

const actionSchema = z.object({
  type: z.enum(['quiz', 'approval'], { required_error: 'Vui lòng chọn một loại hành động.' }),
  config: z.object({
    quizId: z.string().optional(),
  }).default({}),
});

const courseFlowFormSchema = z.object({
  name: z.string().min(3, 'Tên flow phải có ít nhất 3 ký tự.'),
  trigger: z.enum(['before-enroll', 'after-learning'], { required_error: 'Vui lòng chọn một trigger.' }),
  actions: z.array(actionSchema).min(1, 'Phải có ít nhất một hành động.'),
});

type CourseFlowFormValues = z.infer<typeof courseFlowFormSchema>;

const defaultAction: z.infer<typeof actionSchema> = {
  type: 'quiz',
  config: { quizId: '' },
};

export function CourseFlowForm() {
  const { user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [availableQuizzes, setAvailableQuizzes] = useState<{ id: string; title: string }[]>([]);

  // NOTE: In a real app, you would fetch available quizzes from Firestore.
  // We'll simulate this with a static list for now.
  useEffect(() => {
    // async function fetchQuizzes() {
    //   const quizzes = await getAllQuizzesForStaff();
    //   setAvailableQuizzes(quizzes.map(q => ({ id: q.id, title: q.title })));
    // }
    // fetchQuizzes();
    setAvailableQuizzes([
        { id: 'quiz1', title: 'Bài Test Đầu Vào' },
        { id: 'quiz2', title: 'Kiểm Tra Giữa Kỳ' },
    ]);
  }, []);

  const form = useForm<CourseFlowFormValues>({
    resolver: zodResolver(courseFlowFormSchema),
    defaultValues: {
      name: '',
      trigger: 'before-enroll',
      actions: [defaultAction],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'actions',
  });

  async function onSubmit(values: CourseFlowFormValues) {
    setIsLoading(true);
    console.log("Submitting Course Flow:", values);
    // TODO: Add logic to save the course flow to Firestore
    // For now, just simulate a delay and success
    await new Promise(resolve => setTimeout(resolve, 1000));
    toast({
      title: "Đã lưu Course Flow!",
      description: `Flow "${values.name}" đã được lưu thành công.`,
    });
    setIsLoading(false);
    router.push('/admin/course-flows');
  }

  const renderActionConfig = (index: number) => {
    const actionType = form.watch(`actions.${index}.type`);
    if (actionType === 'quiz') {
      return (
        <FormField
          control={form.control}
          name={`actions.${index}.config.quizId`}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Chọn Quiz</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn một bài quiz có sẵn..." />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {availableQuizzes.map(quiz => (
                    <SelectItem key={quiz.id} value={quiz.id}>{quiz.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      );
    }
    // 'approval' has no config for now
    return null;
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <div className="space-y-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tên Flow</FormLabel>
                <FormControl>
                  <Input placeholder="Ví dụ: Flow kiểm tra đầu vào cho người mới" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="trigger"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Trigger (Kích hoạt)</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Chọn thời điểm kích hoạt flow..." />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="before-enroll">Trước khi đăng ký khóa học</SelectItem>
                    <SelectItem value="after-learning">Sau khi học xong tất cả bài học</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <Separator />

        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-medium">Hành động (Actions)</h3>
            <p className="text-sm text-muted-foreground">Xây dựng các bước sẽ diễn ra trong flow này.</p>
          </div>

          {fields.map((field, index) => (
            <div key={field.id} className="rounded-lg border p-4 space-y-4 relative bg-muted/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
                  <span className="font-semibold">Bước {index + 1}</span>
                </div>
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => fields.length > 1 && remove(index)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name={`actions.${index}.type`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Loại hành động</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Chọn một loại hành động..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="quiz"><FileQuestion className="inline-block mr-2 h-4 w-4" />Làm bài kiểm tra (Quiz)</SelectItem>
                          <SelectItem value="approval"><UserCheck className="inline-block mr-2 h-4 w-4" />Chờ phê duyệt (Approval)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <div className="pt-1.5">
                    {renderActionConfig(index)}
                </div>

              </div>
            </div>
          ))}
          <FormMessage>{form.formState.errors.actions?.message}</FormMessage>
          
          <Button type="button" variant="outline" size="sm" onClick={() => append(defaultAction)}>
            <PlusCircle className="mr-2 h-4 w-4" />
            Thêm hành động
          </Button>
        </div>

        <Separator />

        <div className="flex items-center gap-4">
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Lưu Course Flow
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isLoading}>
            Hủy
          </Button>
        </div>
      </form>
    </Form>
  );
}
