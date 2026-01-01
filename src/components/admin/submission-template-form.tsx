
'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Loader2, PlusCircle, Trash2, GripVertical } from 'lucide-react';
import { createSubmissionTemplate, updateSubmissionTemplate, SubmissionTemplate } from '@/firebase/submissions';
import { useTranslation } from '@/hooks/use-translation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '../ui/switch';
import { Label } from '../ui/label';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Separator } from '../ui/separator';
import { Card } from '../ui/card';

const bilingualSchema = z.object({
  vi: z.string().min(1, { message: "Nội dung tiếng Việt không được để trống" }),
  en: z.string().min(1, { message: "Nội dung tiếng Anh không được để trống" }),
});

const formFieldSchema = z.object({
  id: z.string().min(1),
  label: bilingualSchema,
  type: z.enum(['text', 'textarea', 'file']),
  required: z.boolean().default(true),
});

const submissionTemplateFormSchema = z.object({
  title: bilingualSchema,
  description: bilingualSchema,
  fields: z.array(formFieldSchema).min(1, { message: "Phải có ít nhất một trường trong mẫu." }),
  approvalType: z.enum(['manual', 'auto']).default('manual'),
  autoApprovalCriteria: z.object({
      type: z.enum(['on-submit', 'score']).optional(),
      minPercentage: z.number().min(0).max(100).optional(),
  }).optional(),
});

type SubmissionTemplateFormValues = z.infer<typeof submissionTemplateFormSchema>;

interface SubmissionTemplateFormProps {
    template?: SubmissionTemplate;
}

const getBilingualDefault = (field: any) => {
    if (typeof field === 'object' && field !== null) {
        return { vi: field.vi || '', en: field.en || '' };
    }
    if (typeof field === 'string') {
        return { vi: field, en: field };
    }
    return { vi: '', en: '' };
}

const defaultField: z.infer<typeof formFieldSchema> = {
    id: `field_${Date.now()}`,
    label: { vi: '', en: '' },
    type: 'text',
    required: true,
};

export function SubmissionTemplateForm({ template }: SubmissionTemplateFormProps) {
    const { user } = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { t } = useTranslation();
    const [isLoading, setIsLoading] = useState(false);

    const form = useForm<SubmissionTemplateFormValues>({
        resolver: zodResolver(submissionTemplateFormSchema),
        defaultValues: template ? {
            title: getBilingualDefault(template.title),
            description: getBilingualDefault(template.description),
            fields: template.fields.map(f => ({...f, label: getBilingualDefault(f.label)})),
            approvalType: template.approvalType || 'manual',
            autoApprovalCriteria: template.autoApprovalCriteria || { type: 'on-submit' }
        } : {
            title: { vi: '', en: '' },
            description: { vi: '', en: '' },
            fields: [defaultField],
            approvalType: 'manual',
            autoApprovalCriteria: { type: 'on-submit' },
        },
    });

    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: 'fields',
    });

    const approvalType = form.watch('approvalType');
    const autoApprovalType = form.watch('autoApprovalCriteria.type');

    async function onSubmit(values: SubmissionTemplateFormValues) {
        if (!user) {
            toast({ variant: 'destructive', title: t('error'), description: t('must_login')});
            return;
        }
        setIsLoading(true);
        try {
            if (template) {
                await updateSubmissionTemplate(template.id, { ...values, createdBy: user.uid });
                toast({ title: "Đã cập nhật!", description: "Mẫu bài nộp đã được cập nhật thành công." });
            } else {
                await createSubmissionTemplate({ ...values, createdBy: user.uid });
                toast({ title: "Đã tạo!", description: "Mẫu bài nộp mới đã được tạo thành công." });
            }
            router.push('/admin/submission-templates');
            router.refresh();
        } catch (error) {
            console.error("Lỗi lưu mẫu bài nộp:", error);
            toast({
                variant: "destructive",
                title: "Lưu thất bại",
                description: "Đã xảy ra lỗi khi lưu. Vui lòng thử lại."
            });
        } finally {
            setIsLoading(false);
        }
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                <Tabs defaultValue="vi" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                    </TabsList>
                    <TabsContent value="vi" className="mt-4 space-y-4">
                        <FormField control={form.control} name="title.vi" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Tiêu đề Mẫu (VI)</FormLabel>
                                <FormControl><Input placeholder="Ví dụ: Bài nộp cuối khóa" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="description.vi" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Mô tả (VI)</FormLabel>
                                <FormControl><Input placeholder="Hướng dẫn cho học viên..." {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </TabsContent>
                    <TabsContent value="en" className="mt-4 space-y-4">
                        <FormField control={form.control} name="title.en" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Template Title (EN)</FormLabel>
                                <FormControl><Input placeholder="e.g., Final Project Submission" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="description.en" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Description (EN)</FormLabel>
                                <FormControl><Input placeholder="Instructions for the student..." {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </TabsContent>
                </Tabs>
                
                <Separator />

                <div>
                    <h3 className="text-lg font-medium">Cài đặt Phê duyệt</h3>
                    <p className="text-sm text-muted-foreground">Chọn cách thức bài nộp sẽ được phê duyệt.</p>
                </div>

                <FormField
                    control={form.control}
                    name="approvalType"
                    render={({ field }) => (
                        <FormItem className="space-y-3">
                            <FormControl>
                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex space-x-4">
                                    <FormItem className="flex items-center space-x-3 space-y-0">
                                        <FormControl><RadioGroupItem value="manual" /></FormControl>
                                        <FormLabel className="font-normal">Phê duyệt thủ công</FormLabel>
                                    </FormItem>
                                    <FormItem className="flex items-center space-x-3 space-y-0">
                                        <FormControl><RadioGroupItem value="auto" /></FormControl>
                                        <FormLabel className="font-normal">Phê duyệt tự động</FormLabel>
                                    </FormItem>
                                </RadioGroup>
                            </FormControl>
                        </FormItem>
                    )}
                />

                {approvalType === 'auto' && (
                    <Card className="p-4 bg-muted/50">
                        <FormField
                            control={form.control}
                            name="autoApprovalCriteria.type"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                    <FormLabel>Tiêu chí duyệt tự động</FormLabel>
                                    <FormControl>
                                        <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex space-x-4">
                                            <FormItem className="flex items-center space-x-3 space-y-0">
                                                <FormControl><RadioGroupItem value="on-submit" /></FormControl>
                                                <FormLabel className="font-normal">Tự động duyệt khi nộp</FormLabel>
                                            </FormItem>
                                            <FormItem className="flex items-center space-x-3 space-y-0">
                                                <FormControl><RadioGroupItem value="score" /></FormControl>
                                                <FormLabel className="font-normal">Duyệt theo tỷ lệ %</FormLabel>
                                            </FormItem>
                                        </RadioGroup>
                                    </FormControl>
                                </FormItem>
                            )}
                        />
                        {autoApprovalType === 'score' && (
                             <FormField
                                control={form.control}
                                name="autoApprovalCriteria.minPercentage"
                                render={({ field }) => (
                                    <FormItem className="mt-4">
                                        <FormLabel>Tỷ lệ tối thiểu để qua (%)</FormLabel>
                                        <FormControl>
                                            <Input type="number" placeholder="e.g., 80" {...field} onChange={e => field.onChange(parseInt(e.target.value, 10))} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        )}
                    </Card>
                )}


                <Separator />


                <div>
                    <h3 className="text-lg font-medium">Các trường trong Form</h3>
                    <p className="text-sm text-muted-foreground">Xây dựng các trường mà học viên cần điền.</p>
                </div>

                <div className="space-y-4">
                    {fields.map((field, index) => (
                        <div key={field.id} className="rounded-lg border p-4 space-y-4 bg-muted/20 relative">
                             <Button type="button" variant="ghost" size="icon" className="absolute top-2 right-2 h-7 w-7" onClick={() => remove(index)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>

                            <div className="flex items-center gap-4">
                               <FormField control={form.control} name={`fields.${index}.type`} render={({ field }) => (
                                    <FormItem className="w-1/3">
                                        <FormLabel>Loại trường</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl><SelectTrigger><SelectValue/></SelectTrigger></FormControl>
                                            <SelectContent>
                                                <SelectItem value="text">Văn bản ngắn</SelectItem>
                                                <SelectItem value="textarea">Văn bản dài</SelectItem>
                                                <SelectItem value="file">Tải tệp</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name={`fields.${index}.required`} render={({ field }) => (
                                    <FormItem className="flex items-center space-x-2 pt-8">
                                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                                        <Label>Bắt buộc</Label>
                                    </FormItem>
                                )} />
                            </div>
                            
                            <FormField control={form.control} name={`fields.${index}.label.vi`} render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Nhãn (Tiếng Việt)</FormLabel>
                                    <FormControl><Input placeholder="Ví dụ: Link đến video của bạn" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )} />
                             <FormField control={form.control} name={`fields.${index}.label.en`} render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Label (English)</FormLabel>
                                    <FormControl><Input placeholder="e.g., Link to your video" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )} />
                        </div>
                    ))}
                    <FormMessage>{form.formState.errors.fields?.root?.message}</FormMessage>
                </div>
                
                <Button type="button" variant="outline" size="sm" onClick={() => append({ ...defaultField, id: `field_${Date.now()}` })}>
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Thêm trường
                </Button>

                <div className="flex items-center gap-4">
                    <Button type="submit" disabled={isLoading}>
                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {template ? "Cập nhật Mẫu" : "Lưu Mẫu"}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isLoading}>
                        {t('cancel')}
                    </Button>
                </div>
            </form>
        </Form>
    );
}
