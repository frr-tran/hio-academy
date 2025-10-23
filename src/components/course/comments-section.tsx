'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { getCourseComments, addCourseComment, deleteCourseComment, CommentWithUserAndReplies } from '@/firebase/courses';
import { Skeleton } from '@/components/ui/skeleton';
import { CommentForm } from './comment-form';
import { CommentItem } from './comment-item';
import { MessageSquare } from 'lucide-react';

interface CommentsSectionProps {
  courseId: string;
  lessonId?: string;
}

export function CommentsSection({ courseId, lessonId }: CommentsSectionProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comments, setComments] = useState<CommentWithUserAndReplies[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchComments = useCallback(async () => {
    setLoading(true);
    try {
      const fetchedComments = await getCourseComments(courseId, lessonId);
      setComments(fetchedComments);
    } catch (error) {
      console.error('Không thể tải bình luận:', error);
      toast({
        variant: 'destructive',
        title: 'Lỗi',
        description: 'Không thể tải bình luận. Vui lòng thử lại sau.',
      });
    } finally {
      setLoading(false);
    }
  }, [courseId, lessonId, toast]);

  useEffect(() => {
    if (user) {
      fetchComments();
    }
  }, [user, fetchComments]);
  
  const handleCommentSuccess = () => {
    fetchComments(); // Re-fetch all comments to show the new comment/reply
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
        await deleteCourseComment(courseId, commentId);
        toast({ title: 'Đã xóa bình luận' });
        fetchComments(); // Refresh comments
    } catch (error) {
        console.error("Không thể xóa bình luận:", error);
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể xóa bình luận.' });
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
      <h3 className="text-2xl font-semibold flex items-center gap-2">
        <MessageSquare />
        Thảo luận ({commentCount})
      </h3>
      
      <CommentForm
        courseId={courseId}
        lessonId={lessonId}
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
              lessonId={lessonId}
              onReplySuccess={handleCommentSuccess}
            />
          ))
        ) : (
          <p className="text-center text-muted-foreground">Chưa có bình luận nào. Hãy là người đầu tiên bắt đầu cuộc thảo luận!</p>
        )}
      </div>
    </div>
  );
}
