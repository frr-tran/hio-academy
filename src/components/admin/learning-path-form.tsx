'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { Loader2 } from 'lucide-react';
import { Course } from '@/firebase/courses';
import { LearningPath, createLearningPath, updateLearningPath } from '@/firebase/learning-paths';
import { RichTextEditor } from '../ui/rich-text-editor';
import { ScrollArea } from '../ui/scroll-area';
import { Badge } from '../ui/badge';

const ageRanges = ["under-25", "25-35", "over-35"];
const experiences = ["under-1", "1-2", "3", "over-3"];
const professions = ["nursing", "companion", "nanny", "doctor", "other"];

const learningPathFormSchema = z.object({
  title: z.string().min(3, { message: 'Tiêu đề phải có ít nhất 3 ký tự.' }),
  description: z.string().min(10, { message: 'Mô tả phải có ít nhất 10 ký tự.' }),
  targetCriteria: z.object({
    ageRanges: z.array(z.string()),
    experiences: z.array(z.string()),
    professions: z.array(z.string()),
  }),
  courseIds: z.array(z.string()).min(1, 'Bạn phải chọn ít nhất một khóa học.'),
});

type LearningPathFormValues = z.infer<typeof learningPathFormSchema>;

interface LearningPathFormProps {
  learningPath?: LearningPath;
  allCourses: Course[];
}

export function LearningPathForm({ learningPath, allCourses }: LearningPathFormProps) {
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<LearningPathFormValues>({
    resolver: zodResolver(learningPathFormSchema),
    defaultValues: {
      title: learningPath?.title || '',
      description: learningPath?.description || '',
      targetCriteria: {
        ageRanges: learningPath?.targetCriteria.ageRanges || [],
        experiences: learningPath?.targetCriteria.experiences || [],
        professions: learningPath?.targetCriteria.professions || [],
      },
      courseIds: learningPath?.courseIds || [],
    },
  });

  async function onSubmit(values: LearningPathFormValues) {
    if (!user) {
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Bạn phải đăng nhập.' });
      return;
    }
    setIsLoading(true);

    try {
      if (learningPath) {
        // Update existing learning path
        await updateLearningPath(learningPath.id, {
          ...values,
        });
        toast({ title: 'Đã cập nhật!', description: 'Lộ trình học tập đã được cập nhật.' });
      } else {
        // Create new learning path
        await createLearningPath({
          ...values,
          createdBy: user.uid,
        });
        toast({ title: 'Đã tạo!', description: 'Lộ trình học tập mới đã được tạo.' });
      }
      router.push('/admin/learning-paths');
    } catch (error) {
      console.error('Lỗi gửi lộ trình học tập:', error);
      toast({ variant: 'destructive', title: 'Thất bại', description: 'Không thể lưu lộ trình học tập.' });
    } finally {
      setIsLoading(false);
    }
  }
  
  const selectedCourses = allCourses.filter(c => form.watch('courseIds').includes(c.id));

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tiêu đề Lộ trình học tập</FormLabel>
              <FormControl>
                <Input placeholder="ví dụ: Lộ trình cho người mới bắt đầu điều dưỡng" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Mô tả</FormLabel>
              <FormControl>
                <RichTextEditor {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div>
          <h3 className="mb-4 text-lg font-medium">Tiêu chí đối tượng</h3>
          <div className="space-y-4">
            {/* Age Ranges */}
            <FormField
              control={form.control}
              name="targetCriteria.ageRanges"
              render={() => (
                <FormItem>
                  <div className="mb-4">
                    <FormLabel className="text-base">Độ tuổi</FormLabel>
                    <FormDescription>Chọn tất cả độ tuổi áp dụng.</FormDescription>
                  </div>
                  <div className="flex flex-wrap gap-4">
                  {ageRanges.map((item) => (
                    <FormField
                      key={item}
                      control={form.control}
                      name="targetCriteria.ageRanges"
                      render={({ field }) => (
                        <FormItem key={item} className="flex flex-row items-start space-x-3 space-y-0">
                          <FormControl>
                            <Checkbox
                              checked={field.value?.includes(item)}
                              onCheckedChange={(checked) => {
                                return checked
                                  ? field.onChange([...(field.value || []), item])
                                  : field.onChange(field.value?.filter((value) => value !== item));
                              }}
                            />
                          </FormControl>
                          <FormLabel className="font-normal capitalize">{item.replace('-', ' ')}</FormLabel>
                        </FormItem>
                      )}
                    />
                  ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            {/* Experiences */}
            <FormField
              control={form.control}
              name="targetCriteria.experiences"
              render={() => (
                <FormItem>
                   <div className="mb-4">
                    <FormLabel className="text-base">Kinh nghiệm</FormLabel>
                     <FormDescription>Chọn tất cả kinh nghiệm áp dụng.</FormDescription>
                  </div>
                   <div className="flex flex-wrap gap-4">
                  {experiences.map((item) => (
                    <FormField
                      key={item}
                      control={form.control}
                      name="targetCriteria.experiences"
                      render={({ field }) => (
                        <FormItem key={item} className="flex flex-row items-start space-x-3 space-y-0">
                          <FormControl>
                            <Checkbox
                              checked={field.value?.includes(item)}
                              onCheckedChange={(checked) => {
                                return checked
                                  ? field.onChange([...(field.value || []), item])
                                  : field.onChange(field.value?.filter((value) => value !== item));
                              }}
                            />
                          </FormControl>
                          <FormLabel className="font-normal capitalize">{item.replace('-', ' ')}</FormLabel>
                        </FormItem>
                      )}
                    />
                  ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            {/* Professions */}
            <FormField
              control={form.control}
              name="targetCriteria.professions"
              render={() => (
                <FormItem>
                   <div className="mb-4">
                    <FormLabel className="text-base">Ngành nghề</FormLabel>
                     <FormDescription>Chọn tất cả ngành nghề áp dụng.</FormDescription>
                  </div>
                  <div className="flex flex-wrap gap-4">
                  {professions.map((item) => (
                    <FormField
                      key={item}
                      control={form.control}
                      name="targetCriteria.professions"
                      render={({ field }) => (
                        <FormItem key={item} className="flex flex-row items-start space-x-3 space-y-0">
                          <FormControl>
                            <Checkbox
                              checked={field.value?.includes(item)}
                              onCheckedChange={(checked) => {
                                return checked
                                  ? field.onChange([...(field.value || []), item])
                                  : field.onChange(field.value?.filter((value) => value !== item));
                              }}
                            />
                          </FormControl>
                          <FormLabel className="font-normal capitalize">{item}</FormLabel>
                        </FormItem>
                      )}
                    />
                  ))}
                   </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-lg font-medium">Các khóa học trong Lộ trình</h3>
           <p className="text-sm text-muted-foreground mb-4">Chọn các khóa học để đưa vào lộ trình học tập này. Bạn có thể kéo và thả để sắp xếp lại thứ tự.</p>
          <FormField
            control={form.control}
            name="courseIds"
            render={() => (
              <FormItem>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <FormLabel>Các khóa học có sẵn</FormLabel>
                        <ScrollArea className="h-72 w-full rounded-md border">
                          <div className="p-4 space-y-2">
                          {allCourses.filter(c => !form.watch('courseIds').includes(c.id)).map((course) => (
                            <div key={course.id} className="flex items-center justify-between p-2 rounded-md border">
                                <span className="text-sm">{course.title}</span>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                        const currentIds = form.getValues('courseIds');
                                        form.setValue('courseIds', [...currentIds, course.id]);
                                    }}
                                >
                                    Thêm
                                </Button>
                            </div>
                          ))}
                          </div>
                        </ScrollArea>
                    </div>
                    <div>
                        <FormLabel>Các khóa học đã chọn</FormLabel>
                         <ScrollArea className="h-72 w-full rounded-md border">
                            <div className="p-4 space-y-2">
                               {selectedCourses.map((course) => (
                                <div key={course.id} className="flex items-center justify-between p-2 rounded-md border bg-muted/50">
                                    <span className="text-sm">{course.title}</span>
                                     <Button
                                        type="button"
                                        size="sm"
                                        variant="destructive"
                                        onClick={() => {
                                           const currentIds = form.getValues('courseIds');
                                           form.setValue('courseIds', currentIds.filter(id => id !== course.id));
                                        }}
                                    >
                                        Xóa
                                    </Button>
                                </div>
                               ))}
                            </div>
                        </ScrollArea>
                    </div>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="flex items-center gap-4">
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {learningPath ? 'Cập nhật Lộ trình' : 'Tạo Lộ trình'}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()} disabled={isLoading}>
            Hủy
          </Button>
        </div>
      </form>
    </Form>
  );
}
