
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
                description: "Could not load appointment settings."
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
                title: "Deleted!",
                description: "The appointment setting has been deleted.",
            });
            fetchData();
        } catch(error) {
            console.error('Failed to delete setting:', error);
            toast({
                variant: 'destructive',
                title: "Delete Failed",
                description: "Could not delete the setting. Please try again."
            });
        }
    };

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle>Appointment Settings</CardTitle>
                        <CardDescription>Create and manage reusable appointment configurations.</CardDescription>
                    </div>
                    <Button asChild>
                        <Link href="/admin/appointment-settings/new">
                            <PlusCircle className="mr-2 h-4 w-4" />
                            New Setting
                        </Link>
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Times</TableHead>
                                <TableHead>Last Updated</TableHead>
                                <TableHead><span className="sr-only">Actions</span></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                Array.from({ length: 3 }).map((_, i) => (
                                    <TableRow key={i}>
                                        <TableCell><Skeleton className="h-4 w-48" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                        <TableCell><Skeleton className="h-8 w-8 rounded-full" /></TableCell>
                                    </TableRow>
                                ))
                            ) : settings.length > 0 ? (
                                settings.map(setting => (
                                    <TableRow key={setting.id}>
                                        <TableCell className="font-medium">{setting.name}</TableCell>
                                        <TableCell>
                                            <Badge variant={setting.type === 'online' ? 'default' : 'secondary'} className="capitalize">
                                                {setting.type === 'online' ? <Clock className="mr-1 h-3 w-3" /> : <Globe className="mr-1 h-3 w-3" />}
                                                {setting.type}
                                            </Badge>
                                        </TableCell>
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
                                                            <span className="sr-only">Open menu</span>
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem asChild>
                                                            <Link href={`/admin/appointment-settings/${setting.id}`}>
                                                                <Edit className="mr-2 h-4 w-4" /> Edit
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive">
                                                                <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                        <AlertDialogDescription>
                                                            This action cannot be undone. This will permanently delete the appointment setting.
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction
                                                            onClick={() => handleDelete(setting.id)}
                                                            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                                                        >
                                                            Delete
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">
                                        No appointment settings found.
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
