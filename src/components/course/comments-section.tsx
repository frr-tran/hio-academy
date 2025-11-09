'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getCourseComments, deleteCourseComment, CommentWithUserAndReplies } from '@/firebase/courses';
import { Skeleton } from '@/components/ui/skeleton';
import { CommentForm } from './comment-form';
import { CommentItem } from './comment-item';
import { MessageSquare } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface CommentsSectionProps {
  courseId: string;
  lessonSlug?: string;
}

export function CommentsSection({ courseId, lessonSlug }: CommentsSectionProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [comments, setComments] = useState<CommentWithUserAndReplies[]>([]);
  const [loading, setLoading] = useState(true);

  const pathname = usePathname();
  const searchParams = useSearchParams();

  const fetchComments = useCallback(async () => {
    setLoading(true);
    try {
      const fetchedComments = await getCourseComments(courseId, lessonSlug);
      setComments(fetchedComments);
    } catch (error) {
      console.error('Không thể tải bình luận:', error);
      toast({
        variant: 'destructive',
        title: t('error'),
        description: t('comments_load_error'),
      });
    } finally {
      setLoading(false);
    }
  }, [courseId, lessonSlug, toast, t]);

  useEffect(() => {
    if (user) {
      fetchComments();
    }
  }, [user, fetchComments]);

  // This effect handles scrolling to a comment from a URL hash.
  // It runs when the comments data is loaded or when the URL changes.
  useEffect(() => {
    if (loading || typeof window === 'undefined') {
      return;
    }

    const hash = window.location.hash;
    if (hash.startsWith('#comment-')) {
      const commentId = hash.substring(1);
      const el = document.getElementById(commentId);
      if (el) {
        // Use a timeout to ensure the element is painted and ready for interaction.
        // This is especially important for initial page loads.
        setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('animate-pulse-once');
        }, 100); // A short delay is often sufficient.
      }
    }
  }, [comments, loading, pathname, searchParams]); // Depends on comments and loading status
  
  const handleCommentSuccess = () => {
    fetchComments(); // Re-fetch all comments to show the new comment/reply
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
        await deleteCourseComment(courseId, commentId);
        toast({ title: t('comment_deleted') });
        fetchComments(); // Refresh comments
    } catch (error) {
        console.error("Không thể xóa bình luận:", error);
        toast({ variant: 'destructive', title: t('error'), description: t('comment_delete_error') });
    }
  };

  const commentCount = useMemo(() => {
    let count = 0;
    const countReplies = (comment: CommentWithUserAndReplies) => {
        count++;
        comment.replies.forEach(countReplies);
    };
    comments.forEach(countReplies);
    return count;
  }, [comments]);


  if (loading) {
    return (
        <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
        </div>
    );
  }

  return (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold flex items-center gap-2">
        <MessageSquare className="h-4 w-4" />
        {t('discussion')} ({commentCount})
      </h3>
      
      <CommentForm
        courseId={courseId}
        lessonSlug={lessonSlug}
        onSubmitSuccess={handleCommentSuccess}
      />

      <div className="space-y-6">
        {comments.length > 0 ? (
          comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              onDelete={handleDeleteComment}
              courseId={courseId}
              onReplySuccess={handleCommentSuccess}
              lessonSlug={lessonSlug}
            />
          ))
        ) : (
          <p className="text-center text-muted-foreground">{t('no_comments_yet')}</p>
        )}
      </div>
    </div>
  );
}
