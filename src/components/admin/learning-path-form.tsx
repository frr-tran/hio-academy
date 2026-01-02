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
import { useTranslation } from '@/hooks/use-translation';
import { Switch } from '../ui/switch';

const ageRanges = ["under-25", "25-35", "over-35"];
const experiences = ["under-1", "1-2", "3", "over-3"];
const professions = ["nursing", "companion", "nanny", "doctor", "student", "other"];

const learningPathFormSchema = z.object({
  title: z.string().min(3, { message: 'lp_form_error_title_min' }),
  description: z.string().min(10, { message: 'lp_form_error_desc_min' }),
  isPublic: z.boolean().default(true),
  targetCriteria: z.object({
    ageRanges: z.array(z.string()),
    experiences: z.array(z.string()),
    professions: z.array(z.string()),
  }),
  courseIds: z.array(z.string()).min(1, 'lp_form_error_courses_min'),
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
  const { t, language } = useTranslation();

  const getCourseTitle = (course: Course) => {
    if (typeof course.title === 'object' && course.title !== null) {
      return (course.title as any)[language] || course.title.vi;
    }
    return course.title as string;
  };

  const form = useForm<LearningPathFormValues>({
    resolver: zodResolver(learningPathFormSchema),
    defaultValues: {
      title: learningPath?.title || '',
      description: learningPath?.description || '',
      isPublic: learningPath?.isPublic === undefined ? true : learningPath.isPublic,
      targetCriteria: learningPath?.targetCriteria || {
        ageRanges: [],
        experiences: [],
        professions: [],
      },
      courseIds: learningPath?.courseIds || [],
    },
  });

  async function onSubmit(values: LearningPathFormValues) {
    if (!user) {
      toast({ variant: 'destructive', title: t('error'), description: t('must_login_to_manage_lp') });
      return;
    }
    setIsLoading(true);

    try {
      if (learningPath) {
        await updateLearningPath(learningPath.id, {
          ...values,
        });
        toast({ title: t('lp_form_update_success_title'), description: t('lp_form_update_success_desc') });
      } else {
        await createLearningPath({
          ...values,
          createdBy: user.uid,
        });
        toast({ title: t('lp_form_create_success_title'), description: t('lp_form_create_success_desc') });
      }
      router.push('/admin/learning-paths');
    } catch (error) {
      console.error('Lỗi gửi lộ trình học tập:', error);
      toast({ variant: 'destructive', title: t('submission_failed'), description: t('lp_form_submit_error_desc') });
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
              <FormLabel>{t('lp_form_title_label')}</FormLabel>
              <FormControl>
                <Input placeholder={t('lp_form_title_placeholder')} {...field} />
              </FormControl>
              <FormMessage>{form.formState.errors.title?.message && t(form.formState.errors.title.message)}</FormMessage>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('description')}</FormLabel>
              <FormControl>
                <RichTextEditor {...field} />
              </FormControl>
              <FormMessage>{form.formState.errors.description?.message && t(form.formState.errors.description.message)}</FormMessage>
            </FormItem>
          )}
        />
        <FormField
            control={form.control}
            name="isPublic"
            render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                        <FormLabel>{t('public_toggle')}</FormLabel>
                        <FormDescription>
                            {t('publish_course_desc')}
                        </FormDescription>
                    </div>
                    <FormControl>
                        <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                            disabled={isLoading}
                        />
                    </FormControl>
                </FormItem>
            )}
        />

        <div>
          <h3 className="mb-4 text-lg font-medium">{t('lp_form_criteria_title')}</h3>
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="targetCriteria.ageRanges"
              render={() => (
                <FormItem>
                  <div className="mb-4">
                    <FormLabel className="text-base">{t('lp_form_age_label')}</FormLabel>
                    <FormDescription>{t('lp_form_age_desc')}</FormDescription>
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
                          <FormLabel className="font-normal capitalize">{t(item)}</FormLabel>
                        </FormItem>
                      )}
                    />
                  ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="targetCriteria.experiences"
              render={() => (
                <FormItem>
                   <div className="mb-4">
                    <FormLabel className="text-base">{t('lp_form_exp_label')}</FormLabel>
                     <FormDescription>{t('lp_form_exp_desc')}</FormDescription>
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
                          <FormLabel className="font-normal capitalize">{t(item)}</FormLabel>
                        </FormItem>
                      )}
                    />
                  ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="targetCriteria.professions"
              render={() => (
                <FormItem>
                   <div className="mb-4">
                    <FormLabel className="text-base">{t('lp_form_prof_label')}</FormLabel>
                     <FormDescription>{t('lp_form_prof_desc')}</FormDescription>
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
                          <FormLabel className="font-normal capitalize">{t(item)}</FormLabel>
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
          <h3 className="mb-2 text-lg font-medium">{t('lp_form_courses_title')}</h3>
           <p className="text-sm text-muted-foreground mb-4">{t('lp_form_courses_desc')}</p>
          <FormField
            control={form.control}
            name="courseIds"
            render={() => (
              <FormItem>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <FormLabel>{t('lp_form_available_courses')}</FormLabel>
                        <ScrollArea className="h-72 w-full rounded-md border">
                          <div className="p-4 space-y-2">
                          {allCourses.filter(c => !form.watch('courseIds').includes(c.id)).map((course) => (
                            <div key={course.id} className="flex items-center justify-between p-2 rounded-md border">
                                <span className="text-sm">{getCourseTitle(course)}</span>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                        const currentIds = form.getValues('courseIds');
                                        form.setValue('courseIds', [...currentIds, course.id]);
                                    }}
                                >
                                    {t('lp_form_add_button')}
                                </Button>
                            </div>
                          ))}
                          </div>
                        </ScrollArea>
                    </div>
                    <div>
                        <FormLabel>{t('lp_form_selected_courses')}</FormLabel>
                         <ScrollArea className="h-72 w-full rounded-md border">
                            <div className="p-4 space-y-2">
                               {selectedCourses.map((course) => (
                                <div key={course.id} className="flex items-center justify-between p-2 rounded-md border bg-muted/50">
                                    <span className="text-sm">{getCourseTitle(course)}</span>
                                     <Button
                                        type="button"
                                        size="sm"
                                        variant="destructive"
                                        onClick={() => {
                                           const currentIds = form.getValues('courseIds');
                                           form.setValue('courseIds', currentIds.filter(id => id !== course.id));
                                        }}
                                    >
                                        {t('lp_form_remove_button')}
                                    </Button>
                                </div>
                               ))}
                            </div>
                        </ScrollArea>
                    </div>
                </div>
                <FormMessage>{form.formState.errors.courseIds?.message && t(form.formState.errors.courseIds.message)}</FormMessage>
              </FormItem>
            )}
          />
        </div>

        <div className="flex items-center gap-4">
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {learningPath ? t('lp_form_update_button') : t('lp_form_create_button')}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()} disabled={isLoading}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
