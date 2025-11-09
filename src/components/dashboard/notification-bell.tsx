'use client';

import { useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useAuth } from '@/hooks/use-auth';
import { getUserNotifications, Notification } from '@/firebase/notifications';
import { NotificationsPopoverContent } from './notifications-popover';
import { Skeleton } from '../ui/skeleton';
import { SidebarMenuButton } from '../ui/sidebar';
import { useTranslation } from '@/hooks/use-translation';
import { Button } from '../ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export function NotificationBell() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!user) {
        setLoading(false);
        return;
    };

    const fetchNotifications = async () => {
      setLoading(true);
      try {
        const fetchedNotifications = await getUserNotifications(user.uid, 10);
        setNotifications(fetchedNotifications);
        setUnreadCount(fetchedNotifications.filter(n => !n.isRead).length);
      } catch (error) {
        console.error("Không thể tìm nạp thông báo:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchNotifications();

    const interval = setInterval(fetchNotifications, 60000); 

    return () => clearInterval(interval);
  }, [user]);

  const onNotificationsRead = (readIds: string[]) => {
    setNotifications(prev => 
        prev.map(n => readIds.includes(n.id) ? { ...n, isRead: true } : n)
    );
    setUnreadCount(prev => Math.max(0, prev - readIds.length));
  };
  
  if(isMobile) {
    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <button className="relative inline-flex flex-col items-center justify-center text-muted-foreground group-hover:text-primary">
                    <Bell className="w-5 h-5 mb-1" />
                    <span className="text-xs">{t('notifications')}</span>
                    {unreadCount > 0 && (
                        <div className="absolute inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-red-500 border-2 border-white rounded-full -top-1 -right-1 dark:border-gray-900">
                            {unreadCount}
                        </div>
                    )}
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0 mb-4" align="end">
            {loading ? (
                <div className="p-4 space-y-4">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                </div>
            ) : (
                <NotificationsPopoverContent 
                    notifications={notifications}
                    onNotificationsRead={onNotificationsRead}
                />
            )}
            </PopoverContent>
        </Popover>
    )
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <SidebarMenuButton tooltip={t('notifications')} className="relative justify-start w-full">
           <Bell />
           <span>{t('notifications')}</span>
          {unreadCount > 0 && (
            <span className="ml-auto inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-red-100 bg-red-600 rounded-full">
              {unreadCount}
            </span>
          )}
        </SidebarMenuButton>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        {loading ? (
             <div className="p-4 space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
             </div>
        ) : (
            <NotificationsPopoverContent 
                notifications={notifications}
                onNotificationsRead={onNotificationsRead}
            />
        )}
      </PopoverContent>
    </Popover>
  );
}
