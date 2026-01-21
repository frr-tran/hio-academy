'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { UserProfile, updateUserRole } from '@/firebase/auth';
import { Loader2 } from 'lucide-react';

const FormSchema = z.object({
  role: z.enum(['user', 'admin', 'teacher']),
});

type FormValues = z.infer<typeof FormSchema>;

interface EditUserRoleFormProps {
  user: UserProfile;
  onRoleUpdated: () => void;
}

export function EditUserRoleForm({ user, onRoleUpdated }: EditUserRoleFormProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      role: user.role,
    },
  });

  async function onSubmit(values: FormValues) {
    setIsLoading(true);
    try {
      await updateUserRole(user.uid, values.role);
      toast({
        title: 'Đã cập nhật vai trò!',
        description: `Vai trò của ${user.name} đã được thay đổi thành ${values.role}.`,
      });
      onRoleUpdated();
    } catch (error: any) {
      console.error('Lỗi cập nhật vai trò:', error);
      toast({
        variant: 'destructive',
        title: 'Cập nhật thất bại',
        description: 'Không thể cập nhật vai trò của người dùng. Bạn có thể không có quyền cần thiết.',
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
          name="role"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Vai trò mới</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn một vai trò" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="user">Người dùng</SelectItem>
                  <SelectItem value="teacher">Giáo viên</SelectItem>
                  <SelectItem value="admin">Quản trị viên</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        {user.pendingRole === 'teacher' && (
            <p className='text-sm text-amber-600 bg-amber-50 p-2 rounded-md'>Lưu ý: Người dùng này đang yêu cầu vai trò Giáo viên. Thay đổi vai trò ở đây sẽ giải quyết yêu cầu đó.</p>
        )}
        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Lưu thay đổi
        </Button>
      </form>
    </Form>
  );
}
