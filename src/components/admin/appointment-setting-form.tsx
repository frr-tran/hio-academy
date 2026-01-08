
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
import { Loader2, PlusCircle, Trash2 } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { createAppointmentSetting, updateAppointmentSetting, AppointmentSetting } from '@/firebase/appointment-settings';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Separator } from '../ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { translateText } from '@/ai/flows/translate-text-flow';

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
    const { t } = useTranslation();
    const [isLoading, setIsLoading] = useState(false);

    const form = useForm<AppointmentSettingFormValues>({
        resolver: zodResolver(appointmentSettingFormSchema),
        defaultValues: setting ? {
            name: getBilingualDefault(setting.name),
            type: setting.type,
            onlineCallType: setting.onlineCallType || 'internal',
            appointmentLength: setting.appointmentLength || 30,
            availableTimes: setting.availableTimes || ['09:00'],
            address: setting.address || '',
        } : {
            name: { vi: '', en: '' },
            type: 'online',
            onlineCallType: 'internal',
            appointmentLength: 30,
            availableTimes: ['09:00'],
            address: '',
        },
    });
    
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: "availableTimes"
    });

    const appointmentType = form.watch('type');

    async function onSubmit(values: AppointmentSettingFormValues) {
        if (!user) {
            toast({ variant: 'destructive', title: t('error'), description: t('must_login')});
            return;
        }
        setIsLoading(true);
        try {
            const translatedName = await autoTranslateBilingualField(values.name);
            const finalValues = { ...values, name: translatedName };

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
                )}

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

