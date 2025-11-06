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
  const { t, language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  // Function to dynamically fix old, broken notification links
  const getCorrectedLink = (link: string): string => {
    if (!link) return '#';
    // If the link already has a hash, it's likely a new, correct link.
    if (link.includes('#comment-')) {
      return link;
    }
    // This is a legacy link. Try to fix it.
    // e.g., /courses/.../lessons/some-slug/comment-xyz
    const parts = link.split('/');
    const lastPart = parts[parts.length - 1];

    if (lastPart.startsWith('comment-')) {
      // It's a comment link. We need to turn the last part into a hash.
      const newPath = parts.slice(0, -1).join('/');
      return `${newPath}#${lastPart}`;
    }

    // If it's not a recognizable old comment link, return it as is.
    return link;
  };

  const correctedLink = getCorrectedLink(notification.link);

  const translatedTitle = notification.titleKey
    ? t(notification.titleKey)
    : notification.title;
  const translatedMessage = notification.messageKey
    ? t(notification.messageKey, notification.messageParams)
    : notification.message;

  return (
    <Link
      href={correctedLink}
      onClick={onClick}
      className={cn(
        'block p-4 transition-colors hover:bg-muted/50',
        !notification.isRead && 'bg-blue-50 dark:bg-blue-900/20'
      )}
    >
      <div className="flex items-start gap-3">
        {!notification.isRead && <Circle className="h-2 w-2 mt-1.5 fill-current text-blue-500" />}
        <div className={cn("flex-1", notification.isRead && 'pl-5')}>
          <p className="font-semibold">{translatedTitle}</p>
          <p className="text-sm text-muted-foreground">{translatedMessage}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {formatDistanceToNow(notification.createdAt.toDate(), { addSuffix: true, locale })}
          </p>
        </div>
      </div>
    </Link>
  );
}
