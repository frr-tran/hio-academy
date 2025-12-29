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
  name: z.string().min(3, "Tên cài đặt phải có ít nhất 3 ký tự."),
  type: z.enum(['online', 'offline'], { required_error: "Vui lòng chọn loại lịch hẹn." }),
  availableTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Thời gian không hợp lệ (HH:mm)")).min(1, "Phải có ít nhất một khung giờ."),
  address: z.string().optional(),
}).refine(data => {
    if (data.type === 'offline') {
        return !!data.address && data.address.length > 5;
    }
    return true;
}, {
    message: "Địa chỉ là bắt buộc cho lịch hẹn offline và phải dài hơn 5 ký tự.",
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
                toast({ title: "Đã cập nhật!", description: "Cài đặt lịch hẹn đã được cập nhật." });
            } else {
                await createAppointmentSetting({ ...values, createdBy: user.uid });
                toast({ title: "Đã tạo!", description: "Cài đặt lịch hẹn mới đã được tạo." });
            }
            router.push('/admin/appointment-settings');
            router.refresh();
        } catch(error) {
            console.error("Lỗi lưu cài đặt lịch hẹn:", error);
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
                 <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Tên Cài đặt</FormLabel>
                        <FormControl>
                            <Input placeholder="Ví dụ: Lịch tư vấn buổi sáng" {...field} />
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
                 <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                        <FormItem className="space-y-3">
                        <FormLabel>Loại lịch hẹn</FormLabel>
                        <FormControl>
                            <RadioGroup
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                            className="flex space-x-4"
                            >
                            <FormItem className="flex items-center space-x-3 space-y-0">
                                <FormControl><RadioGroupItem value="online" /></FormControl>
                                <FormLabel className="font-normal">Online</FormLabel>
                            </FormItem>
                             <FormItem className="flex items-center space-x-3 space-y-0">
                                <FormControl><RadioGroupItem value="offline" /></FormControl>
                                <FormLabel className="font-normal">Offline</FormLabel>
                            </FormItem>
                            </RadioGroup>
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />

                {appointmentType === 'offline' && (
                     <FormField
                        control={form.control}
                        name="address"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>Địa chỉ</FormLabel>
                            <FormControl>
                                <Input placeholder="Nhập địa chỉ cho buổi hẹn offline" {...field} />
                            </FormControl>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                )}

                <Separator />

                <div>
                    <h3 className="text-lg font-medium">Khung giờ có sẵn</h3>
                    <p className="text-sm text-muted-foreground">Thêm các khung giờ mà học viên có thể chọn.</p>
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
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <Button type="button" variant="ghost" size="icon" onClick={() => fields.length > 1 && remove(index)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                        </div>
                    ))}
                    <FormMessage>{form.formState.errors.availableTimes?.message}</FormMessage>
                    <Button type="button" variant="outline" size="sm" onClick={() => append('10:00')}>
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Thêm khung giờ
                    </Button>
                </div>

                <div className="flex items-center gap-4">
                    <Button type="submit" disabled={isLoading}>
                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {setting ? "Cập nhật" : "Lưu cài đặt"}
                    </Button>
                     <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isLoading}>
                        Hủy
                    </Button>
                </div>
            </form>
        </Form>
    );
}