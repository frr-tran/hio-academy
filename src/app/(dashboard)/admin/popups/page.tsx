
'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { PlusCircle, MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useTranslation } from '@/hooks/use-translation';
import { Popup, getAllPopups, deletePopup } from '@/firebase/popups';

export default function PopupsPage() {
  const { t, language } = useTranslation();
  const { toast } = useToast();
  const locale = language === 'vi' ? vi : enUS;
  
  const [popups, setPopups] = useState<Popup[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const fetchedPopups = await getAllPopups();
      setPopups(fetchedPopups);
    } catch(error) {
      console.error("Failed to fetch popups:", error);
      toast({ variant: 'destructive', title: t('error'), description: t('popup_load_error_desc')});
    } finally {
      setLoading(false);
    }
  }, [toast, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async (popupId: string) => {
    try {
      await deletePopup(popupId);
      toast({ title: t('popup_delete_success_title'), description: t('popup_delete_success_desc') });
      fetchData();
    } catch(error) {
      console.error("Failed to delete popup:", error);
      toast({ variant: 'destructive', title: t('error'), description: t('popup_delete_error_desc') });
    }
  };

  const getDisplayTitle = (title: string | { vi?: string, en?: string }) => {
    if (typeof title === 'object' && title !== null) {
      return title[language] || title.vi || title.en || '';
    }
    return title || '';
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
            <div>
                <CardTitle>{t('popup_manage_title')}</CardTitle>
                <CardDescription>{t('popup_manage_desc')}</CardDescription>
            </div>
            <Button asChild>
                <Link href="/admin/popups/new">
                    <PlusCircle className="mr-2 h-4 w-4" />
                    {t('popup_create_new')}
                </Link>
            </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('title_header')}</TableHead>
                <TableHead>{t('last_updated_header')}</TableHead>
                <TableHead className="text-right">{t('actions_header')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : popups.length > 0 ? (
                popups.map(popup => (
                  <TableRow key={popup.id}>
                    <TableCell className="font-medium">{getDisplayTitle(popup.title)}</TableCell>
                    <TableCell>{popup.updatedAt ? formatDistanceToNow(popup.updatedAt.toDate(), { addSuffix: true, locale }) : 'N/A'}</TableCell>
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
                              <Link href={`/admin/popups/${popup.id}`}>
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
                              {t('popup_delete_confirm_desc')}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDelete(popup.id)}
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
                  <TableCell colSpan={3} className="h-24 text-center">
                    <p className="text-muted-foreground">{t('popup_not_found')}</p>
                    <p className="text-muted-foreground">{t('cf_get_started')}</p>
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
