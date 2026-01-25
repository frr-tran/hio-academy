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
import { Loader2, PlusCircle, Trash2 } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { createAppointmentSetting, updateAppointmentSetting, AppointmentSetting } from '@/firebase/appointment-settings';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Separator } from '../ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { translateText } from '@/ai/flows/translate-text-flow';
import { Switch } from '../ui/switch';
import { SubmissionTemplate, getAllSubmissionTemplates } from '@/firebase/submissions';
import { Checkbox } from '../ui/checkbox';

const bilingualSchema = z.object({
  vi: z.string().optional(),
  en: z.string().optional(),
}).refine(data => data.vi || data.en, {
    message: "Phải có ít nhất một ngôn ngữ được điền.",
    path: ["vi"],
});

const appointmentSettingFormSchema = z.object({
  name: bilingualSchema,
  type: z.enum(['online', 'offline'], { required_error: "appointment_settings_form_error_type_required" }),
  onlineCallType: z.enum(['internal', 'google-meet']).optional(),
  appointmentLength: z.coerce.number().min(5, "Độ dài phải ít nhất 5 phút.").default(30),
  availableTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "appointment_settings_form_error_time_invalid")),
  address: z.string().optional(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: "Định dạng thời gian không hợp lệ (HH:mm)" }).optional().or(z.literal('')),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: "Định dạng thời gian không hợp lệ (HH:mm)" }).optional().or(z.literal('')),
  requiresEvaluation: z.boolean().optional(),
  evaluationTemplateIds: z.array(z.string()).optional(),
  defaultEvaluationTemplateId: z.string().optional(),
}).refine(data => {
    if (data.type === 'offline') {
        return !!data.address && data.address.length > 5;
    }
    return true;
}, {
    message: "appointment_settings_form_error_address_required",
    path: ['address'],
}).refine(data => {
    if (data.type === 'online') {
        return data.availableTimes.length > 0;
    }
    return true;
}, {
    message: "appointment_settings_form_error_times_min",
    path: ['availableTimes'],
}).refine(data => {
    if (data.requiresEvaluation) {
        return data.evaluationTemplateIds && data.evaluationTemplateIds.length > 0;
    }
    return true;
}, {
    message: "Vui lòng chọn ít nhất một mẫu đánh giá.",
    path: ['evaluationTemplateIds'],
}).refine(data => {
    if (data.requiresEvaluation && data.evaluationTemplateIds && data.evaluationTemplateIds.length > 0) {
        return !!data.defaultEvaluationTemplateId;
    }
    return true;
}, {
    message: "Vui lòng chọn một mẫu đánh giá mặc định.",
    path: ['defaultEvaluationTemplateId'],
});


type AppointmentSettingFormValues = z.infer<typeof appointmentSettingFormSchema>;

interface AppointmentSettingFormProps {
    setting?: AppointmentSetting;
}

const getBilingualDefault = (field: any): { vi: string; en: string } => {
    if (typeof field === 'object' && field !== null) {
        return { vi: field.vi || '', en: field.en || '' };
    }
    if (typeof field === 'string') {
        return { vi: field, en: field };
    }
    return { vi: '', en: '' };
};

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


export function AppointmentSettingForm({ setting }: AppointmentSettingFormProps) {
    const { user } = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { t, language } = useTranslation();
    const [isLoading, setIsLoading] = useState(false);
    const [submissionTemplates, setSubmissionTemplates] = useState<SubmissionTemplate[]>([]);
    
    const [showTimeFields, setShowTimeFields] = useState(!!setting?.startTime || !!setting?.endTime);

    useEffect(() => {
        async function fetchTemplates() {
            try {
                const templates = await getAllSubmissionTemplates();
                setSubmissionTemplates(templates);
            } catch (error) {
                console.error("Failed to fetch submission templates:", error);
                toast({ variant: 'destructive', title: t('error'), description: 'Failed to load submission templates.' });
            }
        }
        fetchTemplates();
    }, [toast, t]);

    const form = useForm<AppointmentSettingFormValues>({
        resolver: zodResolver(appointmentSettingFormSchema),
        defaultValues: setting ? {
            name: getBilingualDefault(setting.name),
            type: setting.type,
            onlineCallType: setting.onlineCallType || 'internal',
            appointmentLength: setting.appointmentLength || 30,
            availableTimes: setting.availableTimes || [],
            address: setting.address || '',
            startTime: setting.startTime || '',
            endTime: setting.endTime || '',
            requiresEvaluation: setting.requiresEvaluation || false,
            evaluationTemplateIds: setting.evaluationTemplateIds || [],
            defaultEvaluationTemplateId: setting.defaultEvaluationTemplateId || '',
        } : {
            name: { vi: '', en: '' },
            type: 'online',
            onlineCallType: 'internal',
            appointmentLength: 30,
            availableTimes: ['09:00'],
            address: '',
            startTime: '',
            endTime: '',
            requiresEvaluation: false,
            evaluationTemplateIds: [],
            defaultEvaluationTemplateId: '',
        },
    });
    
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: "availableTimes"
    });

    const appointmentType = form.watch('type');
    const requiresEvaluation = form.watch('requiresEvaluation');
    const selectedTemplateIds = form.watch('evaluationTemplateIds') || [];

    async function onSubmit(values: AppointmentSettingFormValues) {
        if (!user) {
            toast({ variant: 'destructive', title: t('error'), description: t('must_login')});
            return;
        }
        setIsLoading(true);
        try {
            const translatedName = await autoTranslateBilingualField(values.name);
            
            const finalValues = {
                ...values,
                name: translatedName,
                evaluationTemplateIds: values.requiresEvaluation ? values.evaluationTemplateIds : [],
                defaultEvaluationTemplateId: values.requiresEvaluation ? values.defaultEvaluationTemplateId : '',
                availableTimes: values.type === 'offline' ? [] : values.availableTimes,
                address: values.type === 'online' ? '' : values.address,
                startTime: values.type === 'online' || !showTimeFields ? '' : values.startTime,
                endTime: values.type === 'online' || !showTimeFields ? '' : values.endTime,
            };

            if (setting) {
                await updateAppointmentSetting(setting.id, finalValues);
                toast({ title: t('appointment_settings_update_success_title'), description: t('appointment_settings_update_success_desc') });
            } else {
                await createAppointmentSetting({ ...finalValues, createdBy: user.uid });
                toast({ title: t('appointment_settings_create_success_title'), description: t('appointment_settings_create_success_desc') });
            }
            router.push('/admin/appointment-settings');
            router.refresh();
        } catch(error) {
            console.error("Lỗi lưu cài đặt lịch hẹn:", error);
            toast({
                variant: "destructive",
                title: t('appointment_settings_save_fail_title'),
                description: t('appointment_settings_save_fail_desc')
            });
        } finally {
            setIsLoading(false);
        }
    }
    
    const getDisplayTitle = (title: any) => {
        if (typeof title === 'object' && title !== null) {
          return title[language] || title.vi;
        }
        return title;
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                 <Tabs defaultValue="vi" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                    </TabsList>
                    <TabsContent value="vi" className="mt-4">
                        <FormField
                            control={form.control}
                            name="name.vi"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t('appointment_settings_form_name_label')} (VI)</FormLabel>
                                    <FormControl>
                                        <Input placeholder={t('appointment_settings_form_name_placeholder')} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </TabsContent>
                    <TabsContent value="en" className="mt-4">
                        <FormField
                            control={form.control}
                            name="name.en"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Setting Name (EN)</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g., Morning Consultation Slots" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </TabsContent>
                    <FormMessage>
                        {form.formState.errors.name?.root?.message && t(form.formState.errors.name.root.message as any)}
                    </FormMessage>
                 </Tabs>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <FormField
                        control={form.control}
                        name="type"
                        render={({ field }) => (
                            <FormItem className="space-y-3">
                            <FormLabel>{t('appointment_settings_form_type_label')}</FormLabel>
                            <FormControl>
                                <RadioGroup
                                onValueChange={field.onChange}
                                defaultValue={field.value}
                                className="flex space-x-4"
                                >
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="online" /></FormControl>
                                    <FormLabel className="font-normal">{t('appointment_settings_form_type_online')}</FormLabel>
                                </FormItem>
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="offline" /></FormControl>
                                    <FormLabel className="font-normal">{t('appointment_settings_form_type_offline')}</FormLabel>
                                </FormItem>
                                </RadioGroup>
                            </FormControl>
                            <FormMessage>{form.formState.errors.type?.message && t(form.formState.errors.type.message)}</FormMessage>
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="appointmentLength"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Độ dài Lịch hẹn (phút)</FormLabel>
                                <FormControl>
                                    <Input type="number" placeholder="e.g., 30" {...field} />
                                </FormControl>
                                <FormMessage>{form.formState.errors.appointmentLength?.message}</FormMessage>
                            </FormItem>
                        )}
                    />
                </div>

                {appointmentType === 'online' && (
                     <FormField
                        control={form.control}
                        name="onlineCallType"
                        render={({ field }) => (
                            <FormItem className="space-y-3">
                            <FormLabel>Nền tảng gọi Online</FormLabel>
                            <FormControl>
                                <RadioGroup
                                onValueChange={field.onChange}
                                defaultValue={field.value}
                                className="flex space-x-4"
                                >
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="internal" /></FormControl>
                                    <FormLabel className="font-normal">Internal Call</FormLabel>
                                </FormItem>
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="google-meet" /></FormControl>
                                    <FormLabel className="font-normal">Google Meet</FormLabel>
                                </FormItem>
                                </RadioGroup>
                            </FormControl>
                            <FormMessage/>
                            </FormItem>
                        )}
                    />
                )}
                
                {appointmentType === 'offline' && (
                    <div className="space-y-4">
                        <FormField
                            control={form.control}
                            name="address"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>{t('appointment_settings_form_address_label')}</FormLabel>
                                <FormControl>
                                    <Input placeholder={t('appointment_settings_form_address_placeholder')} {...field} />
                                </FormControl>
                                <FormMessage>{form.formState.errors.address?.message && t(form.formState.errors.address.message as any)}</FormMessage>
                                </FormItem>
                            )}
                        />
                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                                <FormLabel>Thiết lập khung giờ hoạt động</FormLabel>
                                <FormDescription>Tùy chọn đặt thời gian bắt đầu và kết thúc cho các buổi hẹn offline.</FormDescription>
                            </div>
                            <FormControl>
                                <Switch
                                    checked={showTimeFields}
                                    onCheckedChange={(checked) => {
                                        setShowTimeFields(checked);
                                        if (!checked) {
                                            form.setValue('startTime', '');
                                            form.setValue('endTime', '');
                                        }
                                    }}
                                />
                            </FormControl>
                        </FormItem>
                        {showTimeFields && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="startTime"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Thời gian bắt đầu (Tùy chọn)</FormLabel>
                                            <FormControl>
                                                <Input type="time" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="endTime"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Thời gian kết thúc (Tùy chọn)</FormLabel>
                                            <FormControl>
                                                <Input type="time" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        )}
                    </div>
                )}

                {appointmentType === 'online' && (
                    <>
                        <Separator />
                        <div className="space-y-4">
                            <h3 className="text-lg font-medium">{t('appointment_settings_form_times_title')}</h3>
                            <p className="text-sm text-muted-foreground">{t('appointment_settings_form_times_desc')}</p>

                            <div className="space-y-4">
                                {fields.map((field, index) => (
                                    <div key={field.id} className="flex items-center gap-2">
                                        <FormField
                                            control={form.control}
                                            name={`availableTimes.${index}`}
                                            render={({ field }) => (
                                                <FormItem className="flex-1">
                                                    <FormControl>
                                                        <Input type="time" {...field} />
                                                    </FormControl>
                                                    <FormMessage>{form.formState.errors.availableTimes?.[index]?.message && t(form.formState.errors.availableTimes?.[index]?.message || '')}</FormMessage>
                                                </FormItem>
                                            )}
                                        />
                                        <Button type="button" variant="ghost" size="icon" onClick={() => fields.length > 1 && remove(index)}>
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                        </Button>
                                    </div>
                                ))}
                                <FormMessage>{form.formState.errors.availableTimes?.root?.message && t(form.formState.errors.availableTimes.root.message as any)}</FormMessage>
                                <Button type="button" variant="outline" size="sm" onClick={() => append('10:00')}>
                                    <PlusCircle className="mr-2 h-4 w-4" />
                                    {t('appointment_settings_form_add_slot')}
                                </Button>
                            </div>
                        </div>
                    </>
                )}

                <Separator />

                 <div className="space-y-4">
                    <FormField
                        control={form.control}
                        name="requiresEvaluation"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                <div className="space-y-0.5">
                                    <FormLabel>Yêu cầu Bình luận/Đánh giá</FormLabel>
                                    <p className="text-sm text-muted-foreground">Bật nếu buổi hẹn này cần giáo viên điền vào một form đánh giá sau khi kết thúc.</p>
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
                    {requiresEvaluation && (
                        <div className="space-y-6 rounded-lg border p-4">
                            <h4 className="font-medium">Cài đặt Đánh giá</h4>
                            <FormField
                                control={form.control}
                                name="evaluationTemplateIds"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Các mẫu đánh giá có thể sử dụng</FormLabel>
                                        <FormDescription>Chọn một hoặc nhiều mẫu sẽ có sẵn để đánh giá cho loại lịch hẹn này.</FormDescription>
                                        <div className="space-y-2 rounded-md border p-2">
                                            {submissionTemplates.map(template => (
                                                <FormItem key={template.id} className="flex flex-row items-center space-x-3">
                                                    <FormControl>
                                                        <Checkbox
                                                            checked={field.value?.includes(template.id)}
                                                            onCheckedChange={(checked) => {
                                                                const newValue = checked
                                                                    ? [...(field.value || []), template.id]
                                                                    : field.value?.filter(id => id !== template.id);
                                                                field.onChange(newValue);
                                                                // If the default is unselected, clear it
                                                                if (!newValue?.includes(form.getValues('defaultEvaluationTemplateId'))) {
                                                                    form.setValue('defaultEvaluationTemplateId', '');
                                                                }
                                                            }}
                                                        />
                                                    </FormControl>
                                                    <FormLabel className="font-normal">{getDisplayTitle(template.title)}</FormLabel>
                                                </FormItem>
                                            ))}
                                        </div>
                                        <FormMessage>{form.formState.errors.evaluationTemplateIds?.message}</FormMessage>
                                    </FormItem>
                                )}
                            />
                            
                            {selectedTemplateIds.length > 0 && (
                                <FormField
                                    control={form.control}
                                    name="defaultEvaluationTemplateId"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Mẫu đánh giá mặc định</FormLabel>
                                            <FormDescription>Chọn mẫu sẽ được sử dụng làm mặc định khi giáo viên bắt đầu đánh giá.</FormDescription>
                                            <FormControl>
                                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="space-y-1">
                                                    {submissionTemplates
                                                        .filter(template => selectedTemplateIds.includes(template.id))
                                                        .map(template => (
                                                            <FormItem key={template.id} className="flex items-center space-x-3">
                                                                <FormControl>
                                                                    <RadioGroupItem value={template.id} />
                                                                </FormControl>
                                                                <FormLabel className="font-normal">{getDisplayTitle(template.title)}</FormLabel>
                                                            </FormItem>
                                                        ))
                                                    }
                                                </RadioGroup>
                                            </FormControl>
                                            <FormMessage>{form.formState.errors.defaultEvaluationTemplateId?.message}</FormMessage>
                                        </FormItem>
                                    )}
                                />
                            )}
                        </div>
                    )}
                 </div>

                <div className="flex items-center gap-4">
                    <Button type="submit" disabled={isLoading}>
                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {setting ? t('appointment_settings_form_update_button') : t('appointment_settings_form_save_button')}
                    </Button>
                     <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isLoading}>
                        {t('cancel')}
                    </Button>
                </div>
            </form>
        </Form>
    );
}
