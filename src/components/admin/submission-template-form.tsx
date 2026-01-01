'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Loader2, PlusCircle, Trash2, GripVertical, FolderPlus, FileText, Mail, Phone, Calendar } from 'lucide-react';
import { createSubmissionTemplate, updateSubmissionTemplate, SubmissionTemplate } from '@/firebase/submissions';
import { useTranslation } from '@/hooks/use-translation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '../ui/switch';
import { Label } from '../ui/label';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Separator } from '../ui/separator';
import { Card, CardContent } from '../ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { translateText } from '@/ai/flows/translate-text-flow';

const bilingualSchema = z.object({
  vi: z.string().optional(),
  en: z.string().optional(),
}).refine(data => (data.vi?.trim() || data.en?.trim()), {
    message: "Phải có ít nhất một ngôn ngữ được điền.",
    path: ["vi"],
});

const formFieldSchema = z.object({
  id: z.string().min(1),
  label: bilingualSchema,
  type: z.enum(['text', 'textarea', 'file', 'radio', 'email', 'tel', 'date']),
  required: z.boolean().default(true),
  options: z.array(z.object({ text: bilingualSchema, isCorrect: z.boolean().optional() })).optional(),
  correctAnswer: z.any().optional(),
});

const fieldGroupSchema = z.object({
    id: z.string().min(1),
    title: bilingualSchema,
    fields: z.array(formFieldSchema).min(1, { message: "Nhóm phải có ít nhất một trường." }),
});

const submissionTemplateFormSchema = z.object({
  title: bilingualSchema,
  description: bilingualSchema,
  fields: z.array(formFieldSchema).optional(),
  fieldGroups: z.array(fieldGroupSchema).optional(),
  approvalType: z.enum(['manual', 'auto']).default('manual'),
  autoApprovalCriteria: z.object({
      type: z.enum(['on-submit', 'score']).optional(),
      minPercentage: z.number().min(0).max(100).optional(),
  }).optional(),
}).refine(data => (data.fields && data.fields.length > 0) || (data.fieldGroups && data.fieldGroups.length > 0), {
    message: "Phải có ít nhất một trường hoặc một nhóm trường trong mẫu.",
    path: ["fields"],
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
    options: [],
    correctAnswer: '',
};

const defaultGroup: z.infer<typeof fieldGroupSchema> = {
    id: `group_${Date.now()}`,
    title: { vi: 'Nhóm Trường Mới', en: 'New Field Group' },
    fields: [defaultField],
}

// Helper for auto-translation
const autoTranslateBilingualField = async (field: { vi?: string; en?: string }): Promise<{ vi: string; en: string }> => {
    const viText = field.vi || '';
    const enText = field.en || '';

    if (!viText && !enText) return { vi: '', en: '' };

    if (viText && !enText) {
        const { translatedText } = await translateText({ textToTranslate: viText, targetLanguage: 'English' });
        return { vi: viText, en: translatedText };
    }
    if (enText && !viText) {
        const { translatedText } = await translateText({ textToTranslate: enText, targetLanguage: 'Vietnamese' });
        return { vi: translatedText, en: enText };
    }
    return { vi: viText, en: enText };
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
            fields: (template.fields || []).map(f => ({...f, label: getBilingualDefault(f.label), options: (f.options || []).map(opt => ({...opt, text: getBilingualDefault(opt.text) }))})),
            fieldGroups: (template.fieldGroups || []).map(g => ({
                ...g,
                title: getBilingualDefault(g.title),
                fields: g.fields.map(f => ({...f, label: getBilingualDefault(f.label), options: (f.options || []).map(opt => ({...opt, text: getBilingualDefault(opt.text) }))}))
            })),
            approvalType: template.approvalType || 'manual',
            autoApprovalCriteria: template.autoApprovalCriteria || { type: 'on-submit' }
        } : {
            title: { vi: '', en: '' },
            description: { vi: '', en: '' },
            fields: [defaultField],
            fieldGroups: [],
            approvalType: 'manual',
            autoApprovalCriteria: { type: 'on-submit' },
        },
    });

    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: 'fields',
    });
     const { fields: groupFields, append: appendGroup, remove: removeGroup } = useFieldArray({
        control: form.control,
        name: 'fieldGroups',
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
            const translatedTitle = await autoTranslateBilingualField(values.title);
            const translatedDescription = await autoTranslateBilingualField(values.description);

            const translatedFields = values.fields ? await Promise.all(
                values.fields.map(async f => ({
                    ...f,
                    label: await autoTranslateBilingualField(f.label),
                    options: f.options ? await Promise.all(f.options.map(async opt => ({...opt, text: await autoTranslateBilingualField(opt.text)}))) : []
                }))
            ) : [];

            const translatedGroups = values.fieldGroups ? await Promise.all(
                values.fieldGroups.map(async g => ({
                    ...g,
                    title: await autoTranslateBilingualField(g.title),
                    fields: await Promise.all(g.fields.map(async f => ({
                        ...f,
                        label: await autoTranslateBilingualField(f.label),
                        options: f.options ? await Promise.all(f.options.map(async opt => ({ ...opt, text: await autoTranslateBilingualField(opt.text)}))) : []
                    })))
                }))
            ) : [];


            const finalValues = { 
                ...values, 
                title: translatedTitle, 
                description: translatedDescription,
                fields: translatedFields,
                fieldGroups: translatedGroups,
            };

            if (template) {
                await updateSubmissionTemplate(template.id, { ...finalValues, createdBy: user.uid });
                toast({ title: "Đã cập nhật!", description: "Mẫu bài nộp đã được cập nhật thành công." });
            } else {
                await createSubmissionTemplate({ ...finalValues, createdBy: user.uid });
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
                       <FieldEditor key={field.id} form={form} fieldIndex={index} removeField={remove} />
                    ))}
                    
                    {groupFields.map((group, index) => (
                        <FieldGroupEditor key={group.id} form={form} groupIndex={index} removeGroup={removeGroup} />
                    ))}
                    
                    <FormMessage>{form.formState.errors.fields?.root?.message}</FormMessage>
                </div>
                
                 <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button type="button" variant="outline" size="sm">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            Thêm
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onSelect={() => append({ ...defaultField, id: `field_${Date.now()}` })}>
                            <FileText className="mr-2 h-4 w-4" />
                            Thêm trường đơn
                        </DropdownMenuItem>
                         <DropdownMenuItem onSelect={() => appendGroup({ ...defaultGroup, id: `group_${Date.now()}` })}>
                            <FolderPlus className="mr-2 h-4 w-4" />
                            Thêm nhóm trường
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>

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

function FieldGroupEditor({ form, groupIndex, removeGroup }: { form: any, groupIndex: number, removeGroup: (index: number) => void }) {
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: `fieldGroups.${groupIndex}.fields`,
    });

    return (
        <Card className="p-4 bg-muted/30">
            <CardContent className="p-0 space-y-4">
                <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-primary">Nhóm Trường</h4>
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeGroup(groupIndex)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                </div>
                <Tabs defaultValue="vi" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                    </TabsList>
                    <TabsContent value="vi" className="mt-4">
                         <FormField control={form.control} name={`fieldGroups.${groupIndex}.title.vi`} render={({ field }) => (
                            <FormItem>
                                <FormLabel>Tiêu đề nhóm (VI)</FormLabel>
                                <FormControl><Input placeholder="Ví dụ: Thông tin cá nhân" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </TabsContent>
                    <TabsContent value="en" className="mt-4">
                         <FormField control={form.control} name={`fieldGroups.${groupIndex}.title.en`} render={({ field }) => (
                            <FormItem>
                                <FormLabel>Group Title (EN)</FormLabel>
                                <FormControl><Input placeholder="e.g., Personal Information" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </TabsContent>
                </Tabs>
               
                <div className="pl-4 border-l-2 border-primary/20 space-y-4">
                    {fields.map((field, fieldIndex) => (
                        <FieldEditor key={field.id} form={form} fieldIndex={fieldIndex} removeField={remove} isGrouped groupIndex={groupIndex}/>
                    ))}
                    <Button type="button" variant="outline" size="sm" onClick={() => append({ ...defaultField, id: `field_grouped_${Date.now()}` })}>
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Thêm trường vào nhóm
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}


function FieldEditor({ form, fieldIndex, removeField, isGrouped = false, groupIndex }: { form: any, fieldIndex: number, removeField: (index: number) => void, isGrouped?: boolean, groupIndex?: number }) {
    const { t } = useTranslation();
    const fieldPath = isGrouped ? `fieldGroups.${groupIndex}.fields.${fieldIndex}` : `fields.${fieldIndex}`;
    const fieldType = form.watch(`${fieldPath}.type`);

    const { fields: optionFields, append: appendOption, remove: removeOption } = useFieldArray({
        control: form.control,
        name: `${fieldPath}.options`,
    });

    const handleRadioChange = (optionIndex: number) => {
        const currentOptions = form.getValues(`${fieldPath}.options`);
        const newOptions = currentOptions.map((opt: any, idx: number) => ({
            ...opt,
            isCorrect: idx === optionIndex
        }));
        form.setValue(`${fieldPath}.options`, newOptions, { shouldValidate: true });
    };

    return (
        <div className="rounded-lg border p-4 space-y-4 bg-background relative">
            <Button type="button" variant="ghost" size="icon" className="absolute top-2 right-2 h-7 w-7" onClick={() => removeField(fieldIndex)}>
                <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
            <div className="flex items-center gap-4">
                <FormField control={form.control} name={`${fieldPath}.type`} render={({ field }) => (
                    <FormItem className="w-1/3">
                        <FormLabel>Loại trường</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl><SelectTrigger><SelectValue/></SelectTrigger></FormControl>
                            <SelectContent>
                                <SelectItem value="text">Văn bản ngắn</SelectItem>
                                <SelectItem value="textarea">Văn bản dài</SelectItem>
                                <SelectItem value="file">Tải tệp</SelectItem>
                                <SelectItem value="radio">Lựa chọn đơn (Radio)</SelectItem>
                                <SelectItem value="email"><Mail className="inline-block mr-2 h-4 w-4" />Email</SelectItem>
                                <SelectItem value="tel"><Phone className="inline-block mr-2 h-4 w-4" />Số điện thoại</SelectItem>
                                <SelectItem value="date"><Calendar className="inline-block mr-2 h-4 w-4" />Ngày</SelectItem>
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )} />
                <FormField control={form.control} name={`${fieldPath}.required`} render={({ field }) => (
                    <FormItem className="flex items-center space-x-2 pt-8">
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                        <Label>Bắt buộc</Label>
                    </FormItem>
                )} />
            </div>
            
            <Tabs defaultValue="vi" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                    <TabsTrigger value="en">English</TabsTrigger>
                </TabsList>
                <TabsContent value="vi" className="mt-4">
                    <FormField control={form.control} name={`${fieldPath}.label.vi`} render={({ field }) => (
                        <FormItem>
                            <FormLabel>Nhãn (Tiếng Việt)</FormLabel>
                            <FormControl><Input placeholder="Ví dụ: Link đến video của bạn" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </TabsContent>
                <TabsContent value="en" className="mt-4">
                     <FormField control={form.control} name={`${fieldPath}.label.en`} render={({ field }) => (
                        <FormItem>
                            <FormLabel>Label (English)</FormLabel>
                            <FormControl><Input placeholder="e.g., Link to your video" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </TabsContent>
            </Tabs>
           
            {fieldType === 'radio' && (
                <div className="space-y-3 pt-2">
                    <Label>Các tùy chọn và Đáp án đúng</Label>
                    {optionFields.map((option, optionIndex) => (
                        <div key={option.id} className="flex items-center gap-2">
                             <RadioGroup onValueChange={() => handleRadioChange(optionIndex)} className="flex items-center">
                                <RadioGroupItem value={String(optionIndex)} checked={form.watch(`${fieldPath}.options.${optionIndex}.isCorrect`)} />
                             </RadioGroup>
                             <Tabs defaultValue="vi" className="w-full">
                                <TabsList className="grid w-full grid-cols-2">
                                    <TabsTrigger value="vi">Tùy chọn (VI)</TabsTrigger>
                                    <TabsTrigger value="en">Option (EN)</TabsTrigger>
                                </TabsList>
                                <TabsContent value="vi" className="mt-4">
                                     <FormField
                                        control={form.control}
                                        name={`${fieldPath}.options.${optionIndex}.text.vi`}
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormControl><Input placeholder={`Tùy chọn ${optionIndex + 1} (VI)`} {...field} /></FormControl>
                                            </FormItem>
                                        )}
                                    />
                                </TabsContent>
                                <TabsContent value="en" className="mt-4">
                                     <FormField
                                        control={form.control}
                                        name={`${fieldPath}.options.${optionIndex}.text.en`}
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormControl><Input placeholder={`Option ${optionIndex + 1} (EN)`} {...field} /></FormControl>
                                            </FormItem>
                                        )}
                                    />
                                </TabsContent>
                            </Tabs>
                            <Button type="button" variant="ghost" size="icon" className="shrink-0 h-8 w-8" onClick={() => removeOption(optionIndex)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                        </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" onClick={() => appendOption({ text: { vi: '', en: '' }, isCorrect: false })}>
                        <PlusCircle className="mr-2 h-4 w-4" />Thêm tùy chọn
                    </Button>
                </div>
            )}

            {fieldType !== 'radio' && fieldType !== 'file' && (
                 <FormField
                    control={form.control}
                    name={`${fieldPath}.correctAnswer`}
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Đáp án đúng (Tùy chọn)</FormLabel>
                            <FormControl><Input type={fieldType === 'date' ? 'date' : 'text'} placeholder="Nhập đáp án đúng nếu cần..." {...field} /></FormControl>
                             <FormDescription>Dùng để tự động chấm điểm nếu được bật.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            )}
        </div>
    );
}
