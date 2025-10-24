'use client';

import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { CommentWithUserAndReplies } from '@/firebase/courses';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { getInitials } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { Trash2, MessageSquare } from 'lucide-react';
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
  } from "@/components/ui/alert-dialog"

interface CommentItemProps {
  comment: CommentWithUserAndReplies;
  onDelete: (commentId: string) => Promise<any>;
  courseId: string;
  onReplySuccess: () => void;
  // Make lessonSlug optional for comments on the main course page
  lessonSlug?: string | null;
}

export function CommentItem({ comment, onDelete, courseId, lessonSlug, onReplySuccess }: CommentItemProps) {
  const { user, role } = useAuth();
  const [isReplying, setIsReplying] = useState(false);
  const { language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  const canDelete = user?.uid === comment.userId || role === 'admin' || role === 'teacher';

  return (
    <div id={`comment-${comment.id}`} className="flex flex-col gap-4 scroll-mt-20">
        <div className="flex gap-4">
            <Avatar className="h-10 w-10">
                <AvatarImage src={`https://picsum.photos/seed/${comment.userId}/100/100`} />
                <AvatarFallback>{getInitials(comment.userName)}</AvatarFallback>
            </Avatar>
            <div className="flex-1">
                <div className="flex items-center justify-between">
                    <div className="flex items-baseline gap-2">
                        <p className="font-semibold">{comment.userName}</p>
                        <p className="text-xs text-muted-foreground">
                            {formatDistanceToNow(comment.createdAt.toDate(), { addSuffix: true, locale })}
                        </p>
                    </div>
                    {canDelete && (
                         <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-7 w-7">
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Bạn có chắc chắn không?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Hành động này không thể hoàn tác. Bình luận sẽ bị xóa vĩnh viễn.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Hủy</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => onDelete(comment.id)} className="bg-destructive hover:bg-destructive/90">Xóa</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                </div>
                <p className="text-sm text-foreground mt-1 whitespace-pre-wrap">{comment.content}</p>
                <div className="mt-2">
                    <Button variant="ghost" size="sm" onClick={() => setIsReplying(!isReplying)}>
                        <MessageSquare className="mr-2 h-4 w-4" />
                        Trả lời
                    </Button>
                </div>
            </div>
        </div>

        {isReplying && (
            <div className="ml-14">
                <CommentForm
                    courseId={courseId}
                    // Pass the slug from the parent comment down to the reply form
                    lessonSlug={comment.lessonSlug}
                    parentId={comment.id}
                    onSubmitSuccess={() => {
                        setIsReplying(false);
                        onReplySuccess();
                    }}
                />
            </div>
        )}

        {comment.replies && comment.replies.length > 0 && (
            <div className="ml-14 space-y-4 border-l-2 pl-4">
                {comment.replies.map((reply) => (
                    <CommentItem
                        key={reply.id}
                        comment={reply}
                        onDelete={onDelete}
                        courseId={courseId}
                        onReplySuccess={onReplySuccess}
                        // Pass down the slug to nested replies
                        lessonSlug={reply.lessonSlug}
                    />
                ))}
            </div>
        )}
    </div>
  );
}
