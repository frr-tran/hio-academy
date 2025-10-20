'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { RatingWithUser } from '@/firebase/courses';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { getInitials } from '@/lib/utils';
import { StarIcon } from '../icons/star-icon';
import { formatDistanceToNow } from 'date-fns';
import { useTranslation } from '@/hooks/use-translation';
import { vi, enUS } from 'date-fns/locale';

interface CourseRatingsDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  ratings: RatingWithUser[];
  courseTitle: string;
}

export function CourseRatingsDialog({
  isOpen,
  onOpenChange,
  ratings,
  courseTitle,
}: CourseRatingsDialogProps) {
  const { language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  const renderStars = (value: number) => {
    return Array.from({ length: 5 }, (_, i) => (
      <StarIcon
        key={i}
        className={`w-4 h-4 ${i < value ? 'text-[#FFC700]' : 'text-muted-foreground/50'}`}
      />
    ));
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl bg-white dark:bg-card">
        <DialogHeader>
          <DialogTitle>Đánh giá cho {courseTitle}</DialogTitle>
          <DialogDescription>
            Xem những gì người học khác nói về khóa học này.
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-[60vh] pr-6">
          <div className="space-y-6">
            {ratings.length > 0 ? (
              ratings.map((rating, index) => (
                <div key={index} className="flex gap-4">
                  <Avatar>
                    <AvatarImage src={rating.userAvatar} />
                    <AvatarFallback>{getInitials(rating.userName)}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                        <h4 className="font-semibold">{rating.userName}</h4>
                        <span className="text-xs text-muted-foreground">
                            {formatDistanceToNow(rating.updatedAt.toDate(), { addSuffix: true, locale })}
                        </span>
                    </div>
                    <div className="flex items-center gap-1 my-1">
                        {renderStars(rating.value)}
                    </div>
                    {rating.comment && (
                        <p className="text-sm text-muted-foreground italic bg-muted/50 p-2 rounded-md">
                            &quot;{rating.comment}&quot;
                        </p>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="flex items-center justify-center h-48 text-muted-foreground">
                <p>Chưa có đánh giá nào cho khóa học này.</p>
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
