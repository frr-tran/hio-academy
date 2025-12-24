'use client';

import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, PlusCircle, Trash2, GripVertical, FileText, CheckSquare, Baseline, TextCursor, Video } from 'lucide-react';
import { Textarea } from '../ui/textarea';
import { createQuiz, updateQuiz, Quiz } from '@/firebase/quizzes';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Checkbox } from '../ui/checkbox';

const optionSchema = z.object({
  text: z.string().min(1, "Nội dung lựa chọn không được để trống."),
  isCorrect: z.boolean().default(false),
});

const questionSchema = z.object({
  text: z.string().min(1, "Nội dung câu hỏi không được để trống."),
  type: z.enum(['single-choice', 'multiple-choice', 'text', 'textarea', 'video']),
  options: z.array(optionSchema).optional(),
  explanation: z.string().optional(),
  hasCorrectAnswer: z.boolean().default(true),
});

const quizFormSchema = z.object({
  title: z.string().min(3, "Tiêu đề phải có ít nhất 3 ký tự."),
  description: z.string().optional(),
  isPublic: z.boolean().default(false),
  requiresApproval: z.boolean().default(false),
  questions: z.array(questionSchema).min(1, "Bài kiểm tra phải có ít nhất một câu hỏi."),
});

type QuizFormValues = z.infer<typeof quizFormSchema>;

interface QuizFormProps {
    quiz?: Quiz | null;
}

const defaultQuestion: z.infer<typeof questionSchema> = {
    text: '',
    type: 'single-choice',
    options: [{ text: '', isCorrect: true }, { text: '', isCorrect: false }],
    explanation: '',
    hasCorrectAnswer: true,
};

export function QuizForm({ quiz }: QuizFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<QuizFormValues>({
    resolver: zodResolver(quizFormSchema),
    defaultValues: {
      title: '',
      description: '',
      isPublic: false,
      requiresApproval: false,
      questions: [defaultQuestion],
    }
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "questions"
  });
  
  useEffect(() => {
    if (quiz) {
        form.reset({
            title: quiz.title,
            description: quiz.description,
            isPublic: quiz.isPublic,
            requiresApproval: quiz.requiresApproval || false,
            questions: quiz.questions,
        });
    } else {
        form.reset({
            title: '',
            description: '',
            isPublic: false,
            requiresApproval: false,
            questions: [defaultQuestion],
        });
    }
  }, [quiz, form]);

  async function onSubmit(values: QuizFormValues) {
    if (!user) {
        toast({
            variant: "destructive",
            title: "Lỗi",
            description: "Bạn cần đăng nhập để quản lý bài kiểm tra."
        });
        return;
    };
    setIsLoading(true);
    try {
        if (quiz) {
            await updateQuiz(quiz.id, values);
            toast({ title: "Thành công", description: "Bài kiểm tra đã được cập nhật." });
        } else {
            await createQuiz({
                ...values,
                createdBy: user.uid,
            });
            toast({ title: "Thành công", description: "Bài kiểm tra đã được tạo thành công." });
        }
        router.push('/admin/quizzes');
        router.refresh();
    } catch (error) {
        console.error("Failed to save quiz:", error);
        toast({
            variant: "destructive",
            title: "Lưu thất bại",
            description: "Đã xảy ra lỗi khi lưu bài kiểm tra. Vui lòng thử lại."
        });
    } finally {
        setIsLoading(false);
    }
  }

  const QuestionTypeIcon = ({type}: {type: string}) => {
    switch (type) {
        case 'single-choice': return <Baseline className="h-4 w-4 text-muted-foreground" />;
        case 'multiple-choice': return <CheckSquare className="h-4 w-4 text-muted-foreground" />;
        case 'text': return <TextCursor className="h-4 w-4 text-muted-foreground" />;
        case 'textarea': return <FileText className="h-4 w-4 text-muted-foreground" />;
        case 'video': return <Video className="h-4 w-4 text-muted-foreground" />;
        default: return null;
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <div className="space-y-4">
            <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
                <FormItem>
                <FormLabel>Tiêu đề bài kiểm tra</FormLabel>
                <FormControl><Input placeholder="Ví dụ: Bài kiểm tra kiến thức cơ bản" {...field} /></FormControl>
                <FormMessage />
                </FormItem>
            )}
            />
            <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
                <FormItem>
                <FormLabel>Mô tả (Tùy chọn)</FormLabel>
                <FormControl><Textarea placeholder="Mô tả ngắn gọn về mục đích của bài kiểm tra này..." {...field} /></FormControl>
                <FormMessage />
                </FormItem>
            )}
            />
             <FormField
                control={form.control}
                name="requiresApproval"
                render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                    <FormLabel>Yêu cầu phê duyệt thủ công</FormLabel>
                    <FormDescription>
                        Nếu bật, kết quả sẽ ở trạng thái chờ cho đến khi được admin/giáo viên duyệt.
                    </FormDescription>
                    </div>
                    <FormControl>
                    <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                    />
                    </FormControl>
                </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="isPublic"
                render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                    <FormLabel>Công khai</FormLabel>
                    <FormDescription>
                        Cho phép giáo viên khác sử dụng bài kiểm tra này.
                    </FormDescription>
                    </div>
                    <FormControl>
                    <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                    />
                    </FormControl>
                </FormItem>
                )}
            />
        </div>

        <div className="space-y-6">
            <div>
                <h3 className="text-lg font-medium">Câu hỏi</h3>
                <p className="text-sm text-muted-foreground">Xây dựng các câu hỏi cho bài kiểm tra của bạn.</p>
            </div>
          {fields.map((field, index) => (
            <div key={field.id} className="rounded-lg border p-4 space-y-4 relative bg-muted/20">
                <div className="flex items-center justify-between">
                     <div className="flex items-center gap-2">
                        <GripVertical className="h-5 w-5 text-muted-foreground cursor-grab" />
                        <span className="font-semibold">Câu {index + 1}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <FormField
                            control={form.control}
                            name={`questions.${index}.type`}
                            render={({ field }) => (
                                <Select onValueChange={(value) => {
                                    field.onChange(value);
                                    const currentQuestion = form.getValues(`questions.${index}`);
                                    const newOptions = (value === 'single-choice' || value === 'multiple-choice') ? [{ text: '', isCorrect: false}] : [];
                                    form.setValue(`questions.${index}.options`, newOptions);
                                }} defaultValue={field.value}>
                                    <FormControl>
                                        <SelectTrigger className="w-[180px]">
                                            <SelectValue placeholder="Chọn loại câu hỏi" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        <SelectItem value="single-choice"><Baseline className="inline-block mr-2 h-4 w-4" />Lựa chọn đơn</SelectItem>
                                        <SelectItem value="multiple-choice"><CheckSquare className="inline-block mr-2 h-4 w-4" />Nhiều lựa chọn</SelectItem>
                                        <SelectItem value="text"><TextCursor className="inline-block mr-2 h-4 w-4" />Văn bản ngắn</SelectItem>
                                        <SelectItem value="textarea"><FileText className="inline-block mr-2 h-4 w-4" />Văn bản dài</SelectItem>
                                        <SelectItem value="video"><Video className="inline-block mr-2 h-4 w-4" />Video</SelectItem>
                                    </SelectContent>
                                </Select>
                            )}
                            />
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => fields.length > 1 && remove(index)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                </div>

                <FormField
                    control={form.control}
                    name={`questions.${index}.text`}
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel className="sr-only">Nội dung câu hỏi</FormLabel>
                            <FormControl><Textarea placeholder="Nhập nội dung câu hỏi ở đây..." {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                
                <QuestionOptionsBuilder form={form} questionIndex={index} />
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => append(defaultQuestion)}><PlusCircle className="mr-2 h-4 w-4" />Thêm câu hỏi</Button>
        </div>

        <Button type="submit" disabled={isLoading}>
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {quiz ? 'Cập nhật bài kiểm tra' : 'Lưu bài kiểm tra'}
        </Button>
      </form>
    </Form>
  );
}


function QuestionOptionsBuilder({ form, questionIndex }: { form: any, questionIndex: number }) {
    const questionType = useWatch({ control: form.control, name: `questions.${questionIndex}.type` });
    const hasCorrectAnswer = useWatch({ control: form.control, name: `questions.${questionIndex}.hasCorrectAnswer` });
    const { fields, append, remove } = useFieldArray({ control: form.control, name: `questions.${questionIndex}.options` });

    const showOptions = questionType === 'single-choice' || questionType === 'multiple-choice';

    const handleRadioChange = (optionIndex: number) => {
        fields.forEach((_, index) => {
            form.setValue(`questions.${questionIndex}.options.${index}.isCorrect`, index === optionIndex, { shouldValidate: true });
        });
    }

    if (questionType === 'video') {
        return (
            <FormItem className="flex flex-row items-center justify-between rounded-lg border bg-background p-3 shadow-sm text-muted-foreground">
                <p className="text-sm">Người dùng sẽ thấy một nút tải lên video để trả lời câu hỏi này.</p>
            </FormItem>
        )
    }

    return (
        <div className="space-y-4">
            <FormField
                control={form.control}
                name={`questions.${questionIndex}.hasCorrectAnswer`}
                render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border bg-background p-3 shadow-sm">
                        <div className="space-y-0.5">
                            <FormLabel>Cung cấp đáp án đúng</FormLabel>
                            <FormDescription>Bật nếu bạn muốn hệ thống chấm điểm câu hỏi này.</FormDescription>
                        </div>
                        <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                    </FormItem>
                )}
            />
            {showOptions && (
                 <div className="space-y-2 pl-4 border-l-2">
                    <FormLabel>Các lựa chọn</FormLabel>
                    {fields.map((item, optionIndex) => (
                        <div key={item.id} className="flex items-center gap-2">
                            {hasCorrectAnswer && (
                                <FormControl>
                                    {questionType === 'single-choice' ? (
                                        <RadioGroup onValueChange={() => handleRadioChange(optionIndex)} >
                                            <RadioGroupItem value={String(optionIndex)} checked={form.watch(`questions.${questionIndex}.options.${optionIndex}.isCorrect`)} />
                                        </RadioGroup>
                                    ) : (
                                        <Checkbox 
                                            checked={form.watch(`questions.${questionIndex}.options.${optionIndex}.isCorrect`)}
                                            onCheckedChange={(checked) => {
                                                form.setValue(`questions.${questionIndex}.options.${optionIndex}.isCorrect`, !!checked, { shouldValidate: true });
                                            }}
                                        />
                                    )}
                                </FormControl>
                            )}
                            <FormField
                                control={form.control}
                                name={`questions.${questionIndex}.options.${optionIndex}.text`}
                                render={({ field }) => (
                                   <FormControl><Input {...field} placeholder={`Lựa chọn ${optionIndex + 1}`} /></FormControl>
                                )}
                            />
                            {fields.length > 1 && <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => remove(optionIndex)}><Trash2 className="h-4 w-4" /></Button>}
                        </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" onClick={() => append({ text: '', isCorrect: false })}>
                        <PlusCircle className="mr-2 h-4 w-4" />Thêm lựa chọn
                    </Button>
                </div>
            )}
            
            {hasCorrectAnswer && (
                <FormField
                    control={form.control}
                    name={`questions.${questionIndex}.explanation`}
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Lời giải thích (Tùy chọn)</FormLabel>
                            <FormControl><Textarea {...field} placeholder="Giải thích tại sao đáp án này đúng..." /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            )}
        </div>
    );
}
