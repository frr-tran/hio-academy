'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { getAllUserNotifications, Notification, markAllNotificationsAsRead, deleteAllUserNotifications } from '@/firebase/notifications';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Bell, BellOff, Trash2, CheckCheck, Loader2 } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { NotificationItem } from '@/components/dashboard/notification-item';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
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


export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const router = useRouter();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const allNotifs = await getAllUserNotifications(user.uid);
      setNotifications(allNotifs);
    } catch (error) {
      console.error('Failed to fetch all notifications:', error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: "Could not load your notifications.",
      });
    } finally {
      setLoading(false);
    }
  }, [user, toast, t]);


  useEffect(() => {
    if (authLoading) return;
    if (!user) {
        router.replace('/login');
        return;
    }

    fetchNotifications();
  }, [user, authLoading, router, fetchNotifications]);
  
  const handleMarkAllRead = async () => {
    if (!user || notifications.filter(n => !n.isRead).length === 0) return;
    setIsProcessing(true);
    try {
        await markAllNotificationsAsRead(user.uid);
        setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
        toast({
            title: t('success'),
            description: "All notifications marked as read.",
        });
    } catch (error) {
        console.error("Failed to mark all as read:", error);
        toast({
            variant: "destructive",
            title: t('error'),
            description: "Could not mark all notifications as read.",
        });
    } finally {
        setIsProcessing(false);
    }
  }

  const handleDeleteAll = async () => {
    if (!user) return;
    setIsProcessing(true);
    try {
        await deleteAllUserNotifications(user.uid);
        setNotifications([]);
        toast({
            title: t('success'),
            description: "All your notifications have been deleted.",
        });
    } catch(error) {
         console.error("Failed to delete all notifications:", error);
         toast({
            variant: "destructive",
            title: t('error'),
            description: "Could not delete all notifications.",
        });
    } finally {
        setIsProcessing(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="space-y-6">
        <Card>
            <CardHeader>
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-4 w-64" />
            </CardHeader>
            <CardContent className="space-y-4">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
            </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <CardTitle className="flex items-center gap-2">
                        <Bell />
                        {t('notifications')}
                    </CardTitle>
                    <CardDescription>{t('all_your_notifications_are_here')}</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                     <Button 
                        variant="outline" 
                        size="sm"
                        onClick={handleMarkAllRead}
                        disabled={isProcessing || notifications.filter(n => !n.isRead).length === 0}
                    >
                        {isProcessing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCheck className="mr-2 h-4 w-4" />}
                        {t('mark_all_as_read')}
                    </Button>
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button 
                                variant="destructive" 
                                size="sm"
                                disabled={isProcessing || notifications.length === 0}
                            >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Xóa tất cả
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Bạn có chắc chắn?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Hành động này không thể hoàn tác. Thao tác này sẽ xóa vĩnh viễn tất cả thông báo của bạn.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Hủy</AlertDialogCancel>
                                <AlertDialogAction onClick={handleDeleteAll}>Xóa</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </div>
        </CardHeader>
        <CardContent>
            {notifications.length > 0 ? (
                <div className="border-t border-b divide-y">
                    {notifications.map(notif => (
                        <NotificationItem 
                            key={notif.id}
                            notification={notif}
                            onClick={() => {
                                // Mark as read logic could be added here if desired
                                router.push(notif.link || '#');
                            }}
                        />
                    ))}
                </div>
            ) : (
                <div className="text-center py-20 text-muted-foreground flex flex-col items-center gap-4">
                    <BellOff className="h-12 w-12" />
                    <p>{t('no_notifications_yet')}</p>
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
