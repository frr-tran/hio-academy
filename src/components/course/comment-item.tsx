'use client';

import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { CommentWithUserAndReplies, Comment } from '@/firebase/courses';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { getInitials } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { Trash2, MessageSquare, MoreHorizontal } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { CommentForm } from './comment-form';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '../ui/badge';

interface CommentItemProps {
  comment: CommentWithUserAndReplies;
  onDelete: (commentId: string) => Promise<any>;
  courseId: string;
  onReplySuccess: () => void;
  lessonSlug?: string | null;
}

const SingleComment = ({
  comment,
  isReply,
  onDelete,
  onReply,
}: {
  comment: Comment;
  isReply: boolean;
  onDelete: (id: string) => void;
  onReply: (userName: string, parentId: string) => void;
}) => {
  const { user, role } = useAuth();
  const { t, language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;
  const canDelete = user?.uid === comment.userId || role === 'admin' || role === 'teacher';

  return (
    <div id={`comment-${comment.id}`} className="flex gap-3 scroll-mt-20">
      <Avatar className="h-8 w-8">
        <AvatarImage src={`https://picsum.photos/seed/${comment.userId}/100/100`} />
        <AvatarFallback>{getInitials(comment.userName)}</AvatarFallback>
      </Avatar>
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <p className="font-semibold text-sm">{comment.userName}</p>
            <p className="text-xs text-muted-foreground">
              {formatDistanceToNow(comment.createdAt.toDate(), { addSuffix: true, locale })}
            </p>
          </div>
          {canDelete && (
             <AlertDialog>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                    <Button aria-haspopup="true" size="icon" variant="ghost" className="h-7 w-7">
                        <MoreHorizontal className="h-4 w-4" />
                        <span className="sr-only">{t('open_menu')}</span>
                    </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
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
                       {t('comment_delete_confirm')}
                    </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                    <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={() => onDelete(comment.id)}
                        className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                    >
                        {t('delete')}
                    </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
        <p className="text-sm text-foreground mt-1 whitespace-pre-wrap">
            {comment.replyToUserName && (
                <span className="bg-primary/10 text-primary font-medium py-0.5 px-1.5 rounded-sm mr-1">
                    @{comment.replyToUserName}
                </span>
            )}
            {comment.content.startsWith(`@${comment.replyToUserName}`) 
                ? comment.content.substring(comment.replyToUserName!.length + 2) 
                : comment.content
            }
        </p>
        
        <div className="mt-1">
          <Button variant="ghost" size="sm" onClick={() => onReply(comment.userName, comment.parentId || comment.id)}>
            <MessageSquare className="mr-2 h-4 w-4" />
            {t('reply')}
          </Button>
        </div>
        
      </div>
    </div>
  );
};


export function CommentItem({ comment, onDelete, courseId, onReplySuccess, lessonSlug }: CommentItemProps) {
  const [replyingTo, setReplyingTo] = useState<{ parentId: string; userName: string } | null>(null);

  const handleReplyClick = (userName: string, parentId: string) => {
    // If clicking the same reply button, toggle it off. Otherwise, set the new reply target.
    setReplyingTo(prev => (prev?.parentId === parentId && prev?.userName === userName ? null : { userName, parentId }));
  };

  return (
    <div className="flex flex-col gap-4">
        {/* Render parent comment */}
        <SingleComment
            comment={comment}
            isReply={false}
            onDelete={onDelete}
            onReply={handleReplyClick}
        />

        {/* Render replies in a flat list */}
        {comment.replies && comment.replies.length > 0 && (
            <div className="ml-8 pl-4 border-l-2 space-y-4">
                {comment.replies.map(reply => (
                    <SingleComment
                        key={reply.id}
                        comment={reply}
                        isReply={true}
                        onDelete={onDelete}
                        onReply={handleReplyClick}
                    />
                ))}
            </div>
        )}
        
        {/* Render the reply form for the entire thread */}
        {replyingTo && (
            <div className="ml-12 pt-2">
                <CommentForm
                    courseId={courseId}
                    lessonSlug={comment.lessonSlug}
                    parentId={replyingTo.parentId}
                    replyToUserName={replyingTo.userName}
                    onSubmitSuccess={() => {
                        setReplyingTo(null);
                        onReplySuccess();
                    }}
                />
            </div>
        )}
    </div>
  );
}
