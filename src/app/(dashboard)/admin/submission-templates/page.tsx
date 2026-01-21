
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { PlusCircle, MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useTranslation } from '@/hooks/use-translation';
import { SubmissionTemplate, getAllSubmissionTemplates, deleteSubmissionTemplate } from '@/firebase/submissions';
import { Badge } from '@/components/ui/badge';
import { AppointmentSetting, getAllAppointmentSettings } from '@/firebase/appointment-settings';
import { CourseFlow, getAllCourseFlows } from '@/firebase/course-flows';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';


export default function SubmissionTemplatesPage() {
    const { t, language } = useTranslation();
    const { toast } = useToast();
    const locale = language === 'vi' ? vi : enUS;

    const [templates, setTemplates] = useState<SubmissionTemplate[]>([]);
    const [settings, setSettings] = useState<AppointmentSetting[]>([]);
    const [flows, setFlows] = useState<CourseFlow[]>([]);
    const [loading, setLoading] = useState(true);

    const getDisplayTitle = (name: any) => {
        if (typeof name === 'object' && name !== null) {
          return name[language] || name.vi;
        }
        return name;
    };

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [fetchedTemplates, fetchedSettings, fetchedFlows] = await Promise.all([
                getAllSubmissionTemplates(),
                getAllAppointmentSettings(),
                getAllCourseFlows()
            ]);
            setTemplates(fetchedTemplates);
            setSettings(fetchedSettings);
            setFlows(fetchedFlows);
        } catch (error) {
            console.error("Failed to fetch page data:", error);
            toast({
                variant: 'destructive',
                title: t('error'),
                description: 'Could not load all necessary data for this page.'
            });
        } finally {
            setLoading(false);
        }
    }, [toast, t]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const flowsByTemplateId = useMemo(() => {
        const map = new Map<string, string[]>();
        if (!flows) return map;

        flows.forEach(flow => {
            flow.triggerGroups.forEach(group => {
                group.actions.forEach(action => {
                    if (action.type === 'submit-work' && action.config?.submissionTemplateId) {
                        const templateId = action.config.submissionTemplateId;
                        if (!map.has(templateId)) {
                            map.set(templateId, []);
                        }
                        map.get(templateId)!.push(flow.name);
                    }
                });
            });
        });
        return map;
    }, [flows]);

    const settingsByTemplateId = useMemo(() => {
        const map = new Map<string, string[]>();
        if (!settings) return map;

        settings.forEach(setting => {
            if (setting.requiresEvaluation && setting.evaluationTemplateId) {
                const templateId = setting.evaluationTemplateId;
                if (!map.has(templateId)) {
                    map.set(templateId, []);
                }
                map.get(templateId)!.push(getDisplayTitle(setting.name));
            }
        });
        return map;
    }, [settings, language]);


    const handleDelete = async (templateId: string) => {
        const usedInSettingsList = settings.filter(s => s.requiresEvaluation && s.evaluationTemplateId === templateId).map(s => getDisplayTitle(s.name));
        const usedInFlows = flowsByTemplateId.get(templateId) || [];

        let inUseError = '';
        if (usedInSettingsList.length > 0) {
            inUseError += `Mẫu này đang được sử dụng trong Cài đặt Lịch hẹn: ${usedInSettingsList.join(', ')}. `;
        }
        if (usedInFlows.length > 0) {
            inUseError += `Mẫu này đang được sử dụng trong Luồng khóa học: ${usedInFlows.join(', ')}.`;
        }

        if (inUseError) {
            toast({
                variant: "destructive",
                title: "Không thể xóa",
                description: inUseError + " Vui lòng gỡ bỏ các liên kết trước khi xóa.",
                duration: 7000,
            });
            return;
        }

        try {
            await deleteSubmissionTemplate(templateId);
            toast({
                title: t('template_delete_success'),
            });
            fetchData();
        } catch (error) {
            console.error('Failed to delete template:', error);
            toast({
                variant: 'destructive',
                title: t('template_delete_fail'),
            });
        }
    };
    

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle>{t('template_management_title')}</CardTitle>
                        <CardDescription>{t('template_management_desc')}</CardDescription>
                    </div>
                    <Button asChild>
                        <Link href="/admin/submission-templates/new">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            {t('template_create_new')}
                        </Link>
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('template_table_header_title')}</TableHead>
                                <TableHead>{t('template_table_header_type')}</TableHead>
                                <TableHead>Sử dụng trong Flow / Lịch hẹn</TableHead>
                                <TableHead>{t('template_table_header_fields')}</TableHead>
                                <TableHead>{t('template_table_header_groups')}</TableHead>
                                <TableHead>{t('template_table_header_approval')}</TableHead>
                                <TableHead>{t('last_updated_header')}</TableHead>
                                <TableHead><span className="sr-only">{t('actions_header')}</span></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                Array.from({ length: 3 }).map((_, i) => (
                                    <TableRow key={i}>
                                        <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
                                    </TableRow>
                                ))
                            ) : templates.length > 0 ? (
                                templates.map(template => {
                                    const usedInFlows = flowsByTemplateId.get(template.id) || [];
                                    const usedInSettings = settingsByTemplateId.get(template.id) || [];
                                    const totalUsages = usedInFlows.length + usedInSettings.length;
                                    const isUsed = totalUsages > 0;
                                    
                                    return (
                                    <TableRow key={template.id}>
                                        <TableCell className="font-medium">{getDisplayTitle(template.title)}</TableCell>
                                        <TableCell>
                                            <Badge variant={template.type === 'evaluation' ? 'secondary' : 'default'}>
                                                {template.type === 'evaluation' ? t('template_type_evaluation_short') : t('template_type_normal_short')}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            {totalUsages > 0 ? (
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Badge variant="outline" className="cursor-pointer">{totalUsages} nơi sử dụng</Badge>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-3 max-w-sm">
                                                        <div className="space-y-3">
                                                            {usedInFlows.length > 0 && (
                                                                <div>
                                                                    <p className="text-xs font-semibold text-muted-foreground">Luồng khóa học:</p>
                                                                    <ul className="list-disc pl-5 space-y-1 mt-1">
                                                                        {usedInFlows.map((flowName, i) => <li key={`flow-${i}`} className="text-sm">{flowName}</li>)}
                                                                    </ul>
                                                                </div>
                                                            )}
                                                            {usedInSettings.length > 0 && (
                                                                <div>
                                                                    <p className="text-xs font-semibold text-muted-foreground">Cài đặt lịch hẹn:</p>
                                                                    <ul className="list-disc pl-5 space-y-1 mt-1">
                                                                        {usedInSettings.map((settingName, i) => <li key={`setting-${i}`} className="text-sm">{settingName}</li>)}
                                                                    </ul>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </PopoverContent>
                                                </Popover>
                                            ) : (
                                                <span className="text-xs text-muted-foreground">Không</span>
                                            )}
                                        </TableCell>
                                        <TableCell>{template.fields?.length || 0}</TableCell>
                                        <TableCell>{template.fieldGroups?.length || 0}</TableCell>
                                        <TableCell>
                                            <Badge variant={template.approvalType === 'auto' ? 'secondary' : 'default'} className="capitalize">
                                                {t(`template_form_approval_${template.approvalType}`)}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            {template.updatedAt ? formatDistanceToNow(template.updatedAt.toDate(), { addSuffix: true, locale }) : 'N/A'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <AlertDialog>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button aria-haspopup="true" size="icon" variant="ghost">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                            <span className="sr-only">{t('open_menu')}</span>
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem asChild>
                                                            <Link href={`/admin/submission-templates/${template.id}`}>
                                                                <Edit className="mr-2 h-4 w-4" /> {t('edit')}
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem
                                                                className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                                                                disabled={isUsed}
                                                            >
                                                                <Trash2 className="mr-2 h-4 w-4" /> {t('delete')}
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>{t('are_you_sure')}</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            {t('template_delete_confirm')}
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                                                        <AlertDialogAction
                                                            onClick={() => handleDelete(template.id)}
                                                            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                                                        >
                                                            {t('delete')}
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                )})
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={8} className="h-24 text-center">
                                        {t('template_not_found')}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    );
}
