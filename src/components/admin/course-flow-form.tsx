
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, PlusCircle, Trash2, GripVertical, Calendar, PanelTopOpen, ClipboardPen } from 'lucide-react';
import { Separator } from '../ui/separator';
import { Popup, getAllPopups } from '@/firebase/popups';
import { createCourseFlow, updateCourseFlow, CourseFlow } from '@/firebase/course-flows';
import { useTranslation } from '@/hooks/use-translation';
import { AppointmentSetting, getAllAppointmentSettings } from '@/firebase/appointment-settings';
import { SubmissionTemplate, getAllSubmissionTemplates } from '@/firebase/submissions';

const actionSchema = z.object({
  type: z.enum(['book-appointment', 'popup-display', 'submit-work'], { required_error: 'cf_form_error_action_type' }),
  config: z.object({
    appointmentSettingId: z.string().optional(),
    popupId: z.string().optional(),
    submissionTemplateId: z.string().optional(),
  }).default({}),
});

const triggerGroupSchema = z.object({
    triggerType: z.enum(['before-enroll', 'after-learning', 'after-certification'], { required_error: 'cf_form_error_trigger_type' }),
    actions: z.array(actionSchema).min(1, 'cf_form_error_action_min'),
});

const courseFlowFormSchema = z.object({
  name: z.string().min(3, 'cf_form_error_name_min'),
  triggerGroups: z.array(triggerGroupSchema).min(1, 'cf_form_error_trigger_min'),
});

type CourseFlowFormValues = z.infer<typeof courseFlowFormSchema>;

interface CourseFlowFormProps {
    flow?: CourseFlow;
}

const defaultAction: z.infer<typeof actionSchema> = { type: 'book-appointment', config: {} };
const defaultTriggerGroup: z.infer<typeof triggerGroupSchema> = { triggerType: 'before-enroll', actions: [defaultAction] };

export function CourseFlowForm({ flow }: CourseFlowFormProps) {
  const { user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);
  const [availablePopups, setAvailablePopups] = useState<Popup[]>([]);
  const [availableAppointmentSettings, setAvailableAppointmentSettings] = useState<AppointmentSetting[]>([]);
  const [availableSubmissionTemplates, setAvailableSubmissionTemplates] = useState<SubmissionTemplate[]>([]);


  useEffect(() => {
    async function fetchData() {
        try {
            const [popups, appointmentSettings, submissionTemplates] = await Promise.all([
              getAllPopups(),
              getAllAppointmentSettings(),
              getAllSubmissionTemplates(),
            ]);
            setAvailablePopups(popups);
            setAvailableAppointmentSettings(appointmentSettings);
            setAvailableSubmissionTemplates(submissionTemplates);
        } catch (error) {
            console.error("Failed to fetch form data:", error);
            toast({
                variant: 'destructive',
                title: t('error'),
                description: "Failed to load required data for the form."
            });
        }
    }
    fetchData();
  }, [toast, t]);

  const form = useForm<CourseFlowFormValues>({
    resolver: zodResolver(courseFlowFormSchema),
    defaultValues: flow ? {
        ...flow
    } : {
      name: '',
      triggerGroups: [defaultTriggerGroup],
    },
  });

  const { fields: triggerGroupFields, append: appendTriggerGroup, remove: removeTriggerGroup } = useFieldArray({
    control: form.control,
    name: 'triggerGroups',
  });

  async function onSubmit(values: CourseFlowFormValues) {
    if (!user) {
        toast({ variant: 'destructive', title: t('error'), description: t('must_login')});
        return;
    }
    setIsLoading(true);
    try {
        if (flow) {
            await updateCourseFlow(flow.id, values);
            toast({
                title: t('cf_update_success_title'),
                description: t('cf_update_success_desc', { name: values.name }),
            });
        } else {
            await createCourseFlow({ ...values, createdBy: user.uid });
            toast({
              title: t('cf_create_success_title'),
              description: t('cf_create_success_desc', { name: values.name }),
            });
        }
        router.push('/admin/course-flows');
        router.refresh();
    } catch(error) {
        console.error("Lỗi lưu Course Flow:", error);
        toast({
            variant: "destructive",
            title: t('cf_form_submit_error_title'),
            description: t('cf_form_submit_error_desc')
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
            name="name"
            render={({ field }) => (
                <FormItem>
                <FormLabel>{t('cf_form_name_label')}</FormLabel>
                <FormControl>
                    <Input placeholder={t('cf_form_name_placeholder')} {...field} />
                </FormControl>
                <FormMessage>{form.formState.errors.name?.message && t(form.formState.errors.name.message)}</FormMessage>
                </FormItem>
            )}
        />
        
        <Separator />
        
        <div>
          <h3 className="text-lg font-medium">{t('cf_form_trigger_groups_title')}</h3>
          <p className="text-sm text-muted-foreground">{t('cf_form_trigger_groups_desc')}</p>
        </div>

        <div className="space-y-6">
            {triggerGroupFields.map((triggerGroup, tgIndex) => (
                <div key={triggerGroup.id} className="rounded-lg border p-4 space-y-4 bg-muted/20">
                     <div className="flex items-center justify-between">
                        <FormField
                            control={form.control}
                            name={`triggerGroups.${tgIndex}.triggerType`}
                            render={({ field }) => (
                            <FormItem className="flex-1">
                                <FormLabel>{t('cf_form_trigger_label')}</FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                    <SelectTrigger>
                                    <SelectValue placeholder={t('cf_form_trigger_placeholder')} />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    <SelectItem value="before-enroll">{t('cf_form_trigger_before_enroll')}</SelectItem>
                                    <SelectItem value="after-learning">{t('cf_form_trigger_after_learning')}</SelectItem>
                                    <SelectItem value="after-certification">{t('cf_form_trigger_after_certification')}</SelectItem>
                                </SelectContent>
                                </Select>
                                <FormMessage>{(form.formState.errors.triggerGroups as any)?.[tgIndex]?.triggerType?.message && t((form.formState.errors.triggerGroups as any)?.[tgIndex]?.triggerType?.message)}</FormMessage>
                            </FormItem>
                            )}
                        />
                        <Button type="button" variant="ghost" size="icon" className="ml-4" onClick={() => triggerGroupFields.length > 1 && removeTriggerGroup(tgIndex)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                    </div>

                    <div className="pl-4 border-l-2 space-y-4">
                        <h4 className="font-semibold text-sm">{t('cf_form_actions_title')}</h4>
                        <ActionsArray form={form} tgIndex={tgIndex} availablePopups={availablePopups} availableAppointmentSettings={availableAppointmentSettings} availableSubmissionTemplates={availableSubmissionTemplates} />
                    </div>
                </div>
            ))}
             <FormMessage>{(form.formState.errors.triggerGroups as any)?.root?.message || (form.formState.errors.triggerGroups as any)?.message && t((form.formState.errors.triggerGroups as any)?.root?.message || (form.formState.errors.triggerGroups as any)?.message)}</FormMessage>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={() => appendTriggerGroup(defaultTriggerGroup)}>
            <PlusCircle className="mr-2 h-4 w-4" />
            {t('cf_form_add_trigger_group')}
        </Button>

        <Separator />

        <div className="flex items-center gap-4">
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {flow ? t('cf_form_update_button') : t('cf_form_save_button')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isLoading}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Form>
  );
}


function ActionsArray({ form, tgIndex, availablePopups, availableAppointmentSettings, availableSubmissionTemplates }: { form: any, tgIndex: number, availablePopups: Popup[], availableAppointmentSettings: AppointmentSetting[], availableSubmissionTemplates: SubmissionTemplate[] }) {
    const { t, language } = useTranslation();
    const { fields, append, remove, update } = useFieldArray({
        control: form.control,
        name: `triggerGroups.${tgIndex}.actions`,
    });

    const getDisplayTitle = (title: any) => {
        if (typeof title === 'object' && title !== null) {
            return title[language] || title.vi || title.en || '';
        }
        return title || '';
    };

    const handleActionTypeChange = (actionIndex: number, newType: string) => {
        const currentAction = form.getValues(`triggerGroups.${tgIndex}.actions.${actionIndex}`);
        // Reset the config to avoid carrying over old values
        update(actionIndex, { ...currentAction, type: newType, config: {} });
    };

    const renderActionConfig = (actionIndex: number) => {
        const actionType = form.watch(`triggerGroups.${tgIndex}.actions.${actionIndex}.type`);
        
        if (actionType === 'book-appointment') {
          return (
             <FormField
              control={form.control}
              name={`triggerGroups.${tgIndex}.actions.${actionIndex}.config.appointmentSettingId`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cài đặt Lịch hẹn</FormLabel>
                   <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                    <SelectTrigger>
                        <SelectValue placeholder="Chọn một cài đặt lịch hẹn..." />
                    </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                    {availableAppointmentSettings.map(setting => (
                        <SelectItem key={setting.id} value={setting.id}>{getDisplayTitle(setting.name)}</SelectItem>
                    ))}
                    </SelectContent>
                </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          );
        }
        if (actionType === 'popup-display') {
          return (
            <FormField
              control={form.control}
              name={`triggerGroups.${tgIndex}.actions.${actionIndex}.config.popupId`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('cf_form_action_select_popup')}</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t('cf_form_action_select_popup_placeholder')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {availablePopups.map(popup => (
                        <SelectItem key={popup.id} value={popup.id}>{getDisplayTitle(popup.title)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          );
        }
        if (actionType === 'submit-work') {
          return (
            <FormField
              control={form.control}
              name={`triggerGroups.${tgIndex}.actions.${actionIndex}.config.submissionTemplateId`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('cf_form_action_select_submission_template')}</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t('cf_form_action_select_submission_template_placeholder')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {availableSubmissionTemplates.map(template => (
                        <SelectItem key={template.id} value={template.id}>{getDisplayTitle(template.title)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          );
        }
        
        return null;
    };


    return (
        <div className="space-y-4">
             {fields.map((action, actionIndex) => (
                <div key={action.id} className="p-3 bg-background border rounded-md space-y-3">
                    <div className="flex items-center justify-between">
                         <div className="flex items-center gap-2 text-sm font-medium">
                            <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                            <span>{t('cf_form_action_step', { index: actionIndex + 1 })}</span>
                         </div>
                        <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => fields.length > 1 && remove(actionIndex)}>
                           <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name={`triggerGroups.${tgIndex}.actions.${actionIndex}.type`}
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>{t('cf_form_action_type_label')}</FormLabel>
                                <Select 
                                    onValueChange={(value) => handleActionTypeChange(actionIndex, value)} 
                                    defaultValue={field.value}
                                >
                                    <FormControl>
                                    <SelectTrigger>
                                        <SelectValue placeholder={t('cf_form_action_type_placeholder')} />
                                    </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        <SelectItem value="book-appointment"><Calendar className="inline-block mr-2 h-4 w-4" />{t('cf_form_action_type_appointment')}</SelectItem>
                                        <SelectItem value="popup-display"><PanelTopOpen className="inline-block mr-2 h-4 w-4" />{t('cf_form_action_type_popup')}</SelectItem>
                                        <SelectItem value="submit-work"><ClipboardPen className="inline-block mr-2 h-4 w-4" />{t('cf_form_action_type_submission')}</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FormMessage>{(form.formState.errors.triggerGroups as any)?.[tgIndex]?.actions?.[actionIndex]?.type?.message && t((form.formState.errors.triggerGroups as any)?.[tgIndex]?.actions?.[actionIndex]?.type?.message)}</FormMessage>
                                </FormItem>
                            )}
                        />
                        <div>{renderActionConfig(actionIndex)}</div>
                    </div>
                </div>
            ))}
             <FormMessage>{(form.formState.errors.triggerGroups as any)?.[tgIndex]?.actions?.message && t((form.formState.errors.triggerGroups as any)?.[tgIndex]?.actions?.message)}</FormMessage>
            <Button type="button" variant="outline" size="sm" onClick={() => append({ type: 'book-appointment', config: {} })}>
                <PlusCircle className="mr-2 h-4 w-4" />
                {t('cf_form_add_action')}
            </Button>
        </div>
    )
}

    