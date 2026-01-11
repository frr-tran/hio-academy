'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useToast } from '@/hooks/use-toast';
import { updateUserOnboarding, OnboardingData, UserProfile } from '@/firebase/auth';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useTranslation } from '@/hooks/use-translation';

const formSchema = z.object({
  ageRange: z.enum(['under-25', '25-35', 'over-35'], {
    required_error: 'Vui lòng chọn độ tuổi của bạn.',
  }),
  experience: z.enum(['under-1', '1-2', '3', 'over-3'], {
    required_error: 'Vui lòng chọn số năm kinh nghiệm.',
  }),
  profession: z.enum(['nursing', 'companion', 'nanny', 'doctor', 'student', 'other'], {
    required_error: 'Vui lòng chọn ngành nghề của bạn.',
  }),
});

interface OnboardingFormProps {
  onSuccess?: () => void;
}

export function OnboardingForm({ onSuccess }: OnboardingFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const { user, profile, forceRefreshUserProfile } = useAuth();
  const { t } = useTranslation();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
        ageRange: profile?.ageRange || undefined,
        experience: profile?.experience || undefined,
        profession: profile?.profession || undefined,
    }
  });

  useEffect(() => {
    if(profile) {
        form.reset({
            ageRange: profile.ageRange,
            experience: profile.experience,
            profession: profile.profession,
        });
    }
  }, [profile, form]);


  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!user) {
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Không tìm thấy người dùng. Vui lòng đăng nhập lại.'});
        router.push('/login');
        return;
    }
    setIsLoading(true);
    try {
      await updateUserOnboarding(user.uid, values);
      
      await forceRefreshUserProfile();
      
      toast({
        title: 'Cảm ơn bạn!',
        description: 'Thông tin của bạn đã được lưu lại.',
      });

      if (onSuccess) {
        onSuccess();
      } else {
        router.push('/dashboard');
      }

    } catch (error: any) {
      console.error('Lỗi cập nhật onboarding:', error);
      toast({
        variant: 'destructive',
        title: 'Lưu thất bại',
        description: 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.',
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
          name="ageRange"
          render={({ field }) => (
            <FormItem className="space-y-3">
              <FormLabel>Độ tuổi của bạn?</FormLabel>
              <FormControl>
                <RadioGroup
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  className="flex flex-col space-y-1"
                >
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="under-25" />
                    </FormControl>
                    <FormLabel className="font-normal">Dưới 25 tuổi</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="25-35" />
                    </FormControl>
                    <FormLabel className="font-normal">25-35 tuổi</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="over-35" />
                    </FormControl>
                    <FormLabel className="font-normal">Trên 35 tuổi</FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="experience"
          render={({ field }) => (
            <FormItem className="space-y-3">
              <FormLabel>Số năm kinh nghiệm làm việc?</FormLabel>
              <FormControl>
                <RadioGroup
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  className="flex flex-col space-y-1"
                >
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="under-1" />
                    </FormControl>
                    <FormLabel className="font-normal">Dưới 1 năm</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="1-2" />
                    </FormControl>
                    <FormLabel className="font-normal">1-2 năm</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="3" />
                    </FormControl>
                    <FormLabel className="font-normal">3 năm</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="over-3" />
                    </FormControl>
                    <FormLabel className="font-normal">Trên 3 năm</FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="profession"
          render={({ field }) => (
            <FormItem className="space-y-3">
              <FormLabel>Ngành nghề của bạn?</FormLabel>
              <FormControl>
                <RadioGroup
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  className="flex flex-col space-y-1"
                >
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="nursing" />
                    </FormControl>
                    <FormLabel className="font-normal">Điều dưỡng</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="companion" />
                    </FormControl>
                    <FormLabel className="font-normal">Đồng hành</FormLabel>
                  </FormItem>
                   <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="nanny" />
                    </FormControl>
                    <FormLabel className="font-normal">Bảo mẫu</FormLabel>
                  </FormItem>
                   <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="doctor" />
                    </FormControl>
                    <FormLabel className="font-normal">Bác sĩ</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="student" />
                    </FormControl>
                    <FormLabel className="font-normal">Sinh viên</FormLabel>
                  </FormItem>
                   <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="other" />
                    </FormControl>
                    <FormLabel className="font-normal">Khác</FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          type="submit"
          className="w-full"
          disabled={isLoading}
        >
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {onSuccess ? 'Lưu thay đổi' : 'Hoàn thành'}
        </Button>
      </form>
    </Form>
  );
}
