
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
import { Loader2, PlusCircle, Trash2 } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { createAppointmentSetting, updateAppointmentSetting, AppointmentSetting } from '@/firebase/appointment-settings';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Separator } from '../ui/separator';

const appointmentSettingFormSchema = z.object({
  name: z.string().min(3, "appointment_settings_form_error_name_min"),
  type: z.enum(['online', 'offline'], { required_error: "appointment_settings_form_error_type_required" }),
  availableTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "appointment_settings_form_error_time_invalid")).min(1, "appointment_settings_form_error_times_min"),
  address: z.string().optional(),
}).refine(data => {
    if (data.type === 'offline') {
        return !!data.address && data.address.length > 5;
    }
    return true;
}, {
    message: "appointment_settings_form_error_address_required",
    path: ['address'],
});

type AppointmentSettingFormValues = z.infer<typeof appointmentSettingFormSchema>;

interface AppointmentSettingFormProps {
    setting?: AppointmentSetting;
}

export function AppointmentSettingForm({ setting }: AppointmentSettingFormProps) {
    const { user } = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const { t } = useTranslation();
    const [isLoading, setIsLoading] = useState(false);

    const form = useForm<AppointmentSettingFormValues>({
        resolver: zodResolver(appointmentSettingFormSchema),
        defaultValues: setting ? {
            ...setting,
        } : {
            name: '',
            type: 'online',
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
            if (setting) {
                await updateAppointmentSetting(setting.id, values);
                toast({ title: t('appointment_settings_update_success_title'), description: t('appointment_settings_update_success_desc') });
            } else {
                await createAppointmentSetting({ ...values, createdBy: user.uid });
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
                 <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>{t('appointment_settings_form_name_label')}</FormLabel>
                        <FormControl>
                            <Input placeholder={t('appointment_settings_form_name_placeholder')} {...field} />
                        </FormControl>
                        <FormMessage>{form.formState.errors.name?.message && t(form.formState.errors.name.message)}</FormMessage>
                        </FormItem>
                    )}
                />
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
                            <FormMessage>{form.formState.errors.address?.message && t(form.formState.errors.address.message)}</FormMessage>
                            </FormItem>
                        )}
                    />
                )}

                <Separator />

                <div>
                    <h3 className="text-lg font-medium">{t('appointment_settings_form_times_title')}</h3>
                    <p className="text-sm text-muted-foreground">{t('appointment_settings_form_times_desc')}</p>
                </div>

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
                    <FormMessage>{form.formState.errors.availableTimes?.root?.message && t(form.formState.errors.availableTimes.root.message)}</FormMessage>
                    <Button type="button" variant="outline" size="sm" onClick={() => append('10:00')}>
                        <PlusCircle className="mr-2 h-4 w-4" />
                        {t('appointment_settings_form_add_slot')}
                    </Button>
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

    