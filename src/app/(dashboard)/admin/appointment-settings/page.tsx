'use client';
import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { PlusCircle, MoreHorizontal, Edit, Trash2, Globe, Clock } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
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
import { AppointmentSetting, getAllAppointmentSettings, deleteAppointmentSetting } from '@/firebase/appointment-settings';

export default function AppointmentSettingsPage() {
    const { t, language } = useTranslation();
    const { toast } = useToast();
    const locale = language === 'vi' ? vi : enUS;

    const [settings, setSettings] = useState<AppointmentSetting[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const fetchedSettings = await getAllAppointmentSettings();
            setSettings(fetchedSettings);
        } catch (error) {
            console.error("Failed to fetch appointment settings:", error);
            toast({
                variant: 'destructive',
                title: t('error'),
                description: t('appointment_settings_load_error')
            });
        } finally {
            setLoading(false);
        }
    }, [toast, t]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleDelete = async (settingId: string) => {
        try {
            await deleteAppointmentSetting(settingId);
            toast({
                title: t('appointment_settings_delete_success_title'),
                description: t('appointment_settings_delete_success_desc'),
            });
            fetchData();
        } catch(error) {
            console.error('Failed to delete setting:', error);
            toast({
                variant: 'destructive',
                title: t('appointment_settings_delete_fail_title'),
                description: t('appointment_settings_delete_fail_desc')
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
                        <CardTitle>{t('appointment_settings_title')}</CardTitle>
                        <CardDescription>{t('appointment_settings_desc')}</CardDescription>
                    </div>
                    <Button asChild>
                        <Link href="/admin/appointment-settings/new">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            {t('appointment_settings_new_button')}
                        </Link>
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('appointment_settings_table_name')}</TableHead>
                                <TableHead>{t('appointment_settings_table_type')}</TableHead>
                                <TableHead>Độ dài (phút)</TableHead>
                                <TableHead>{t('appointment_settings_table_times')}</TableHead>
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
                                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
                                    </TableRow>
                                ))
                            ) : settings.length > 0 ? (
                                settings.map(setting => (
                                    <TableRow key={setting.id}>
                                        <TableCell className="font-medium">{getDisplayTitle(setting.name)}</TableCell>
                                        <TableCell>
                                            <Badge variant={setting.type === 'online' ? 'default' : 'secondary'} className="capitalize">
                                                {setting.type === 'online' ? <Clock className="mr-1 h-3 w-3" /> : <Globe className="mr-1 h-3 w-3" />}
                                                {setting.type}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>{setting.appointmentLength}</TableCell>
                                        <TableCell>{setting.availableTimes.length}</TableCell>
                                        <TableCell>
                                            {setting.updatedAt ? formatDistanceToNow(setting.updatedAt.toDate(), { addSuffix: true, locale }) : 'N/A'}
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
                                                            <Link href={`/admin/appointment-settings/${setting.id}`}>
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
                                                            {t('appointment_settings_delete_confirm_desc')}
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                                                        <AlertDialogAction
                                                            onClick={() => handleDelete(setting.id)}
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
                                    <TableCell colSpan={6} className="h-24 text-center">
                                        {t('appointment_settings_not_found')}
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
