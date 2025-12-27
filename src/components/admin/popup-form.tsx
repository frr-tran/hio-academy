
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useState, useEffect } from 'react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const bilingualSchema = z.object({
  vi: z.string().optional(),
  en: z.string().optional(),
});

const popupFormSchema = z.object({
  title: bilingualSchema,
  contentType: z.enum(['html', 'text']).default('html'),
  content: bilingualSchema,
});

type PopupFormValues = z.infer<typeof popupFormSchema>;

interface PopupFormProps {
    popup?: Popup;
}

const getBilingualDefault = (field: any) => {
    if (typeof field === 'object' && field !== null) {
        return { vi: field.vi || '', en: field.en || '' };
    }
    if (typeof field === 'string') {
        return { vi: field, en: field };
    }
    return { vi: '', en: '' };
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
        title: getBilingualDefault(popup.title),
        content: getBilingualDefault(popup.content),
        contentType: popup.contentType || 'html',
    } : {
      title: { vi: '', en: '' },
      content: { vi: '', en: '' },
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
                description: t('popup_update_success_desc', { name: values.title.vi || values.title.en }),
            });
        } else {
            await createPopup({ ...values, createdBy: user.uid });
            toast({
              title: t('popup_create_success_title'),
              description: t('popup_create_success_desc', { name: values.title.vi || values.title.en }),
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
        
        <Tabs defaultValue="vi" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="vi">Tiếng Việt</TabsTrigger>
            <TabsTrigger value="en">English</TabsTrigger>
          </TabsList>
          <TabsContent value="vi" className="mt-4">
            <FormField
                control={form.control}
                name="title.vi"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>{t('popup_form_title_label')} (VI)</FormLabel>
                    <FormControl>
                        <Input placeholder={t('popup_form_title_placeholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
          </TabsContent>
          <TabsContent value="en" className="mt-4">
             <FormField
                control={form.control}
                name="title.en"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>{t('popup_form_title_label')} (EN)</FormLabel>
                    <FormControl>
                        <Input placeholder={t('popup_form_title_placeholder')} {...field} />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
            />
          </TabsContent>
        </Tabs>
        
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
        
        <Tabs defaultValue="vi" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="vi">Nội dung (VI)</TabsTrigger>
                <TabsTrigger value="en">Content (EN)</TabsTrigger>
            </TabsList>
             <TabsContent value="vi" className="mt-4">
                <FormField
                    control={form.control}
                    name="content.vi"
                    render={({ field }) => (
                        <FormItem>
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
                        <FormMessage/>
                        </FormItem>
                    )}
                />
            </TabsContent>
            <TabsContent value="en" className="mt-4">
                <FormField
                    control={form.control}
                    name="content.en"
                    render={({ field }) => (
                        <FormItem>
                        <FormControl>
                            {contentType === 'html' ? (
                                <Textarea 
                                    {...field} 
                                    placeholder="Enter HTML content for the popup body..." 
                                    className="min-h-[200px] font-mono text-sm"
                                />
                            ) : (
                                <RichTextEditor 
                                    {...field} 
                                    placeholder="Enter text content for the popup..."
                                />
                            )}
                        </FormControl>
                        <FormMessage/>
                        </FormItem>
                    )}
                />
            </TabsContent>
        </Tabs>
        
        <FormMessage>{form.formState.errors.content?.message && t(form.formState.errors.content.message)}</FormMessage>
        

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
