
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
import { Loader2, PlusCircle, Trash2, GripVertical, FileQuestion, Calendar } from 'lucide-react';
import { Separator } from '../ui/separator';
import { Quiz, getAllQuizzesForStaff } from '@/firebase/quizzes';
import { createCourseFlow, updateCourseFlow, CourseFlow } from '@/firebase/course-flows';

const actionSchema = z.object({
  type: z.enum(['quiz', 'book-appointment'], { required_error: 'Vui lòng chọn một loại hành động.' }),
  config: z.object({
    quizId: z.string().optional(),
    appointmentTitle: z.string().optional(),
  }).default({}),
});

const triggerGroupSchema = z.object({
    triggerType: z.enum(['before-enroll', 'after-learning'], { required_error: 'Vui lòng chọn một trigger.' }),
    actions: z.array(actionSchema).min(1, 'Phải có ít nhất một hành động trong mỗi trigger.'),
});

const courseFlowFormSchema = z.object({
  name: z.string().min(3, 'Tên flow phải có ít nhất 3 ký tự.'),
  triggerGroups: z.array(triggerGroupSchema).min(1, 'Phải có ít nhất một nhóm trigger.'),
});

type CourseFlowFormValues = z.infer<typeof courseFlowFormSchema>;

interface CourseFlowFormProps {
    flow?: CourseFlow;
}

const defaultAction: z.infer<typeof actionSchema> = { type: 'quiz', config: { quizId: '' } };
const defaultTriggerGroup: z.infer<typeof triggerGroupSchema> = { triggerType: 'before-enroll', actions: [defaultAction] };

export function CourseFlowForm({ flow }: CourseFlowFormProps) {
  const { user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [availableQuizzes, setAvailableQuizzes] = useState<Quiz[]>([]);

  useEffect(() => {
    async function fetchQuizzes() {
        try {
            const quizzes = await getAllQuizzesForStaff();
            setAvailableQuizzes(quizzes);
        } catch (error) {
            console.error("Failed to fetch quizzes for form:", error);
            toast({
                variant: 'destructive',
                title: 'Lỗi tải Quiz',
                description: 'Không thể tải danh sách các bài kiểm tra có sẵn.'
            });
        }
    }
    fetchQuizzes();
  }, [toast]);

  const form = useForm<CourseFlowFormValues>({
    resolver: zodResolver(courseFlowFormSchema),
    defaultValues: flow ? {
        name: flow.name,
        triggerGroups: flow.triggerGroups,
    } : {
      name: '',
      triggerGroups: [defaultTriggerGroup],
    },
  });

  const { fields: triggerGroupFields, append: appendTriggerGroup, remove: removeTriggerGroup } = useFieldArray({
    control: form.control,
    name: 'triggerGroups',
  });

  async function onSubmit(values: CourseFlowFormValues) {
    if (!user) {
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Bạn cần đăng nhập để thực hiện.'});
        return;
    }
    setIsLoading(true);
    try {
        if (flow) {
            await updateCourseFlow(flow.id, values);
            toast({
                title: "Đã cập nhật Course Flow!",
                description: `Flow "${values.name}" đã được cập nhật thành công.`,
            });
        } else {
            await createCourseFlow({ ...values, createdBy: user.uid });
            toast({
              title: "Đã tạo Course Flow!",
              description: `Flow "${values.name}" đã được lưu thành công.`,
            });
        }
        router.push('/admin/course-flows');
        router.refresh();
    } catch(error) {
        console.error("Lỗi lưu Course Flow:", error);
        toast({
            variant: "destructive",
            title: "Lưu thất bại",
            description: "Đã xảy ra lỗi khi lưu. Vui lòng thử lại."
        })
    } finally {
        setIsLoading(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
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
        
        <Separator />
        
        <div>
          <h3 className="text-lg font-medium">Các nhóm Trigger</h3>
          <p className="text-sm text-muted-foreground">Một flow có thể có nhiều nhóm trigger. Mỗi nhóm sẽ kích hoạt một chuỗi hành động riêng.</p>
        </div>

        <div className="space-y-6">
            {triggerGroupFields.map((triggerGroup, tgIndex) => (
                <div key={triggerGroup.id} className="rounded-lg border p-4 space-y-4 bg-muted/20">
                     <div className="flex items-center justify-between">
                        <FormField
                            control={form.control}
                            name={`triggerGroups.${tgIndex}.triggerType`}
                            render={({ field }) => (
                            <FormItem className="flex-1">
                                <FormLabel>Trigger (Kích hoạt)</FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                    <SelectTrigger>
                                    <SelectValue placeholder="Chọn thời điểm kích hoạt..." />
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
                        <Button type="button" variant="ghost" size="icon" className="ml-4" onClick={() => triggerGroupFields.length > 1 && removeTriggerGroup(tgIndex)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                    </div>

                    <div className="pl-4 border-l-2 space-y-4">
                        <h4 className="font-semibold text-sm">Hành động cho trigger này:</h4>
                        <ActionsArray form={form} tgIndex={tgIndex} availableQuizzes={availableQuizzes} />
                    </div>
                </div>
            ))}
             <FormMessage>{(form.formState.errors.triggerGroups as any)?.root?.message || (form.formState.errors.triggerGroups as any)?.message}</FormMessage>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={() => appendTriggerGroup(defaultTriggerGroup)}>
            <PlusCircle className="mr-2 h-4 w-4" />
            Thêm nhóm Trigger
        </Button>

        <Separator />

        <div className="flex items-center gap-4">
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {flow ? 'Cập nhật Flow' : 'Lưu Course Flow'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isLoading}>
            Hủy
          </Button>
        </div>
      </form>
    </Form>
  );
}


function ActionsArray({ form, tgIndex, availableQuizzes }: { form: any, tgIndex: number, availableQuizzes: Quiz[] }) {
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: `triggerGroups.${tgIndex}.actions`,
    });

    const renderActionConfig = (actionIndex: number) => {
        const actionType = form.watch(`triggerGroups.${tgIndex}.actions.${actionIndex}.type`);
        if (actionType === 'quiz') {
        return (
            <FormField
            control={form.control}
            name={`triggerGroups.${tgIndex}.actions.${actionIndex}.config.quizId`}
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
        if (actionType === 'book-appointment') {
          return (
            <FormField
              control={form.control}
              name={`triggerGroups.${tgIndex}.actions.${actionIndex}.config.appointmentTitle`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tiêu đề cuộc hẹn</FormLabel>
                  <FormControl>
                    <Input placeholder="Ví dụ: Tư vấn lộ trình học" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          );
        }
        return null;
    };


    return (
        <div className="space-y-4">
             {fields.map((action, actionIndex) => (
                <div key={action.id} className="p-3 bg-background border rounded-md space-y-3">
                    <div className="flex items-center justify-between">
                         <div className="flex items-center gap-2 text-sm font-medium">
                            <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                            <span>Bước {actionIndex + 1}</span>
                         </div>
                        <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => fields.length > 1 && remove(actionIndex)}>
                           <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name={`triggerGroups.${tgIndex}.actions.${actionIndex}.type`}
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>Loại hành động</FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Chọn loại hành động..." />
                                    </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        <SelectItem value="quiz"><FileQuestion className="inline-block mr-2 h-4 w-4" />Làm bài kiểm tra</SelectItem>
                                        <SelectItem value="book-appointment"><Calendar className="inline-block mr-2 h-4 w-4" />Đặt lịch hẹn</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                        <div>{renderActionConfig(actionIndex)}</div>
                    </div>
                </div>
            ))}
             <FormMessage>{(form.formState.errors.triggerGroups as any)?.[tgIndex]?.actions?.message}</FormMessage>
            <Button type="button" variant="outline" size="sm" onClick={() => append({ type: 'quiz', config: { quizId: '' } })}>
                <PlusCircle className="mr-2 h-4 w-4" />
                Thêm hành động
            </Button>
        </div>
    )
}

    