'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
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

export function NotificationBell() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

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

    // Simple polling for real-time updates for now
    const interval = setInterval(fetchNotifications, 60000); // Poll every 60 seconds

    return () => clearInterval(interval);
  }, [user]);

  const onNotificationsRead = (readIds: string[]) => {
    setNotifications(prev => 
        prev.map(n => readIds.includes(n.id) ? { ...n, isRead: true } : n)
    );
    setUnreadCount(prev => Math.max(0, prev - readIds.length));
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <div className="relative flex items-center w-full cursor-pointer">
          <Bell className="mr-2 h-4 w-4" />
          <span>Thông báo</span>
          {unreadCount > 0 && (
            <span className="absolute right-0 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-red-100 transform translate-x-1/2 -translate-y-1/2 bg-red-600 rounded-full">
              {unreadCount}
            </span>
          )}
          <span className="sr-only">Mở thông báo</span>
        </div>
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
