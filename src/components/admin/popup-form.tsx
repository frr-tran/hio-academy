
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Loader2 } from 'lucide-react';
import { createPopup, updatePopup, Popup } from '@/firebase/popups';
import { RichTextEditor } from '../ui/rich-text-editor';
import { useTranslation } from '@/hooks/use-translation';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Textarea } from '../ui/textarea';

const popupFormSchema = z.object({
  title: z.string().min(3, 'popup_form_error_title_min'),
  contentType: z.enum(['html', 'text']).default('html'),
  content: z.string().min(10, 'popup_form_error_content_min'),
});

type PopupFormValues = z.infer<typeof popupFormSchema>;

interface PopupFormProps {
    popup?: Popup;
}

export function PopupForm({ popup }: PopupFormProps) {
  const { user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<PopupFormValues>({
    resolver: zodResolver(popupFormSchema),
    defaultValues: popup ? {
        title: popup.title,
        content: popup.content,
        contentType: popup.contentType || 'html',
    } : {
      title: '',
      content: '',
      contentType: 'html',
    },
  });

  const contentType = form.watch('contentType');

  async function onSubmit(values: PopupFormValues) {
    if (!user) {
        toast({ variant: 'destructive', title: t('error'), description: t('must_login')});
        return;
    }
    setIsLoading(true);
    try {
        if (popup) {
            await updatePopup(popup.id, values);
            toast({
                title: t('popup_update_success_title'),
                description: t('popup_update_success_desc', { name: values.title }),
            });
        } else {
            await createPopup({ ...values, createdBy: user.uid });
            toast({
              title: t('popup_create_success_title'),
              description: t('popup_create_success_desc', { name: values.title }),
            });
        }
        router.push('/admin/popups');
        router.refresh();
    } catch(error) {
        console.error("Lỗi lưu Popup:", error);
        toast({
            variant: "destructive",
            title: t('popup_form_submit_error_title'),
            description: t('popup_form_submit_error_desc')
        })
    } finally {
        setIsLoading(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
                <FormItem>
                <FormLabel>{t('popup_form_title_label')}</FormLabel>
                <FormControl>
                    <Input placeholder={t('popup_form_title_placeholder')} {...field} />
                </FormControl>
                <FormMessage>{form.formState.errors.title?.message && t(form.formState.errors.title.message)}</FormMessage>
                </FormItem>
            )}
        />
        
        <FormField
            control={form.control}
            name="contentType"
            render={({ field }) => (
                <FormItem className="space-y-3">
                    <FormLabel>{t('popup_content_type_label')}</FormLabel>
                    <FormControl>
                        <RadioGroup
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                        className="flex items-center space-x-4"
                        >
                        <FormItem className="flex items-center space-x-2 space-y-0">
                            <FormControl>
                            <RadioGroupItem value="html" />
                            </FormControl>
                            <FormLabel className="font-normal">{t('popup_content_type_html')}</FormLabel>
                        </FormItem>
                        <FormItem className="flex items-center space-x-2 space-y-0">
                            <FormControl>
                            <RadioGroupItem value="text" />
                            </FormControl>
                            <FormLabel className="font-normal">{t('popup_content_type_text')}</FormLabel>
                        </FormItem>
                        </RadioGroup>
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />

        <FormField
            control={form.control}
            name="content"
            render={({ field }) => (
                <FormItem>
                <FormLabel>{t('popup_form_content_label')}</FormLabel>
                <FormControl>
                    {contentType === 'html' ? (
                        <Textarea 
                            {...field} 
                            placeholder={t('popup_form_content_placeholder')} 
                            className="min-h-[200px] font-mono text-sm"
                        />
                    ) : (
                        <RichTextEditor 
                            {...field} 
                            placeholder={t('popup_form_content_placeholder_text')}
                        />
                    )}
                </FormControl>
                <FormMessage>{form.formState.errors.content?.message && t(form.formState.errors.content.message)}</FormMessage>
                </FormItem>
            )}
        />

        <div className="flex items-center gap-4">
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {popup ? t('popup_form_update_button') : t('popup_form_save_button')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isLoading}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
