'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useToast } from '@/hooks/use-toast';
// The AI flow is no longer used for creation, but we keep the types.
import { CreateUserInput, CreateUserInputSchema } from '@/ai/flows/create-user';
// We now directly use the client-side auth function.
import { signUpWithEmail } from '@/firebase/auth';
import { Loader2 } from 'lucide-react';

interface CreateUserFormProps {
    onUserCreated: () => void;
}

export function CreateUserForm({ onUserCreated }: CreateUserFormProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  // The Zod schema remains the same.
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(CreateUserInputSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: 'user',
    },
  });

  async function onSubmit(values: CreateUserInput) {
    setIsLoading(true);
    try {
      // Direct call to the client-side auth function.
      // Firestore Security Rules will enforce that only admins can do this.
      await signUpWithEmail(values.name, values.email, values.password, values.role);
      
      toast({
        title: 'Đã tạo người dùng!',
        description: 'Tài khoản người dùng mới đã được tạo thành công.',
      });
      onUserCreated();
    } catch (error: any) {
      console.error('Lỗi tạo người dùng:', error);
      let errorMessage = 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.';
      if (error.code === 'auth/email-already-in-use' || error.message.includes('EMAIL_EXISTS')) {
        errorMessage = 'Email này đã được đăng ký.';
      } else if (error.code === 'permission-denied') {
        errorMessage = 'Bạn không có quyền thực hiện hành động này.';
      }
      toast({
        variant: 'destructive',
        title: 'Tạo thất bại',
        description: errorMessage,
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Họ và tên</FormLabel>
              <FormControl>
                <Input placeholder="John Doe" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input placeholder="name@example.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Mật khẩu</FormLabel>
              <FormControl>
                <Input type="password" placeholder="••••••••" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="role"
          render={({ field }) => (
            <FormItem className="space-y-3">
              <FormLabel>Chọn một vai trò</FormLabel>
              <FormControl>
                <RadioGroup
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  className="flex space-x-4"
                >
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="user" />
                    </FormControl>
                    <FormLabel className="font-normal">Người dùng</FormLabel>
                  </FormItem>
                   <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="teacher" />
                    </FormControl>
                    <FormLabel className="font-normal">Giáo viên</FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-3 space-y-0">
                    <FormControl>
                      <RadioGroupItem value="admin" />
                    </FormControl>
                    <FormLabel className="font-normal">Quản trị viên</FormLabel>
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
          Tạo người dùng
        </Button>
      </form>
    </Form>
  );
}
