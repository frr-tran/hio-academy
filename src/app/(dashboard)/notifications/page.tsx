
'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { getAllUserNotifications, Notification } from '@/firebase/notifications';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Bell, BellOff } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { NotificationItem } from '@/components/dashboard/notification-item';
import { useRouter } from 'next/navigation';


export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const router = useRouter();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
        router.replace('/login');
        return;
    }

    const fetchNotifications = async () => {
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
    };

    fetchNotifications();
  }, [user, authLoading, t, toast, router]);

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
          <CardTitle className="flex items-center gap-2">
            <Bell />
            {t('notifications')}
          </CardTitle>
          <CardDescription>{t('all_your_notifications_are_here')}</CardDescription>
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

