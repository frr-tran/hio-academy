'use client';

import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useTranslation } from '@/hooks/use-translation';
import { Notification } from '@/firebase/notifications';
import { cn } from '@/lib/utils';
import { Circle } from 'lucide-react';

interface NotificationItemProps {
  notification: Notification;
  onClick: () => void;
}

export function NotificationItem({ notification, onClick }: NotificationItemProps) {
  const { language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  return (
    <Link href={notification.link || '#'} passHref>
      <a
        onClick={onClick}
        className={cn(
          'block p-4 transition-colors hover:bg-muted/50',
          !notification.isRead && 'bg-blue-50 dark:bg-blue-900/20'
        )}
      >
        <div className="flex items-start gap-3">
          {!notification.isRead && <Circle className="h-2 w-2 mt-1.5 fill-current text-blue-500" />}
          <div className={cn("flex-1", notification.isRead && 'pl-5')}>
            <p className="font-semibold">{notification.title}</p>
            <p className="text-sm text-muted-foreground">{notification.message}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {formatDistanceToNow(notification.createdAt.toDate(), { addSuffix: true, locale })}
            </p>
          </div>
        </div>
      </a>
    </Link>
  );
}
