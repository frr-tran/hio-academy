'use client';

import { ScrollArea } from '@/components/ui/scroll-area';
import { Notification, markNotificationAsRead, markAllNotificationsAsRead } from '@/firebase/notifications';
import { NotificationItem } from './notification-item';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '../ui/button';
import { BellOff } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface NotificationsPopoverContentProps {
  notifications: Notification[];
  onNotificationsRead: (readIds: string[]) => void;
}

export function NotificationsPopoverContent({
  notifications,
  onNotificationsRead,
}: NotificationsPopoverContentProps) {
  const { user } = useAuth();
  const { t } = useTranslation();

  const handleItemClick = async (notification: Notification) => {
    if (!notification.isRead && user) {
      try {
        await markNotificationAsRead(user.uid, notification.id);
        onNotificationsRead([notification.id]);
      } catch (error) {
        console.error("Không thể đánh dấu thông báo là đã đọc:", error);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    const unreadIds = notifications.filter(n => !n.isRead).map(n => n.id);
    if (unreadIds.length > 0) {
        try {
            await markAllNotificationsAsRead(user.uid);
            onNotificationsRead(unreadIds);
        } catch (error) {
            console.error("Không thể đánh dấu tất cả là đã đọc:", error);
        }
    }
  }

  return (
    <div>
      <div className="p-4 border-b">
        <h4 className="text-lg font-medium leading-none">{t('notifications')}</h4>
      </div>
      <ScrollArea className="h-80">
        {notifications.length > 0 ? (
          notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onClick={() => handleItemClick(notification)}
            />
          ))
        ) : (
          <div className="flex flex-col items-center justify-center h-full p-8 text-center text-muted-foreground">
            <BellOff className="h-8 w-8 mb-4" />
            <p>{t('no_notifications_yet')}</p>
          </div>
        )}
      </ScrollArea>
      <div className="p-2 border-t">
        <Button variant="link" size="sm" className="w-full" onClick={handleMarkAllRead} disabled={!notifications.some(n => !n.isRead)}>
            {t('mark_all_as_read')}
        </Button>
      </div>
    </div>
  );
}
