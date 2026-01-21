'use client';

import { useState, useEffect, useCallback } from 'react';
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

export default function SubmissionTemplatesPage() {
    const { t, language } = useTranslation();
    const { toast } = useToast();
    const locale = language === 'vi' ? vi : enUS;

    const [templates, setTemplates] = useState<SubmissionTemplate[]>([]);
    const [settings, setSettings] = useState<AppointmentSetting[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [fetchedTemplates, fetchedSettings] = await Promise.all([
                getAllSubmissionTemplates(),
                getAllAppointmentSettings()
            ]);
            setTemplates(fetchedTemplates);
            setSettings(fetchedSettings);
        } catch (error) {
            console.error("Failed to fetch submission templates:", error);
            toast({
                variant: 'destructive',
                title: t('error'),
                description: t('template_load_error')
            });
        } finally {
            setLoading(false);
        }
    }, [toast, t]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleDelete = async (templateId: string) => {
        const isUsed = settings.some(s => s.requiresEvaluation && s.evaluationTemplateId === templateId);
        if (isUsed) {
            toast({
                variant: "destructive",
                title: "Không thể xóa",
                description: "Mẫu này đang được sử dụng bởi một hoặc nhiều Cài đặt Lịch hẹn. Vui lòng gỡ bỏ liên kết trước khi xóa.",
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
    
    const getDisplayTitle = (name: any) => {
        if (typeof name === 'object' && name !== null) {
          return name[language] || name.vi;
        }
        return name;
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
                                        <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
                                    </TableRow>
                                ))
                            ) : templates.length > 0 ? (
                                templates.map(template => (
                                    <TableRow key={template.id}>
                                        <TableCell className="font-medium">{getDisplayTitle(template.title)}</TableCell>
                                        <TableCell>
                                            <Badge variant={template.type === 'evaluation' ? 'secondary' : 'default'}>
                                                {template.type === 'evaluation' ? t('template_type_evaluation_short') : t('template_type_normal_short')}
                                            </Badge>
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
                                                            <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive">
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
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-24 text-center">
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
