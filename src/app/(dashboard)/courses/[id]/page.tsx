'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useRouter, usePathname, useSearchParams } from 'next/navigation';
import { getCourseById, Course, Module, checkEnrollment, withdrawFromCourse, getLessonProgressForCourse, LessonProgress, rateCourse, getUserRatingForCourse, getCourseRatingDetails, getAllRatingsForCourse, RatingWithUser } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, ArrowLeft, Lock, LogOut, CheckCircle, Circle, ChevronRight, Award, PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';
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
import { cn, slugify } from '@/lib/utils';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { StarIcon } from '@/components/icons/star-icon';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { CourseRatingsDialog } from '@/components/course/course-ratings';
import { CommentsSection } from '@/components/course/comments-section';
import { AssistantFAB } from '@/components/assistant/assistant-trigger';

export default function CourseViewerPage() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { user, role, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const id = params.id as string;
  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState(false);
  const [progress, setProgress] = useState<Map<string, LessonProgress>>(new Map());
  const [userRating, setUserRating] = useState<number | null>(null);
  const [allRatings, setAllRatings] = useState<RatingWithUser[]>([]);
  const [ratingDetails, setRatingDetails] = useState({ averageRating: 0, ratingCount: 0});
  const [isRating, setIsRating] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const { t } = useTranslation();
  
  const [isRatingDialogOpen, setRatingDialogOpen] = useState(false);
  const [isRatingsListOpen, setRatingsListOpen] = useState(false);
  const [pendingRating, setPendingRating] = useState<number | null>(null);
  const [ratingComment, setRatingComment] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      if (hash.startsWith('#comment-')) {
        const commentId = hash.substring(1); // Remove #
        const el = document.getElementById(commentId);
        if (el) {
          setTimeout(() => {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('animate-pulse-once'); // You may need to define this class in your CSS for a highlight effect
          }, 500);
        }
      }
    }
  }, [pathname, searchParams]); // Rerun when page path or search params changes

  const fetchCourseData = useCallback(async () => {
    if (!user || !id) return;

    setLoading(true);
    try {
        const [fetchedCourse, enrolled, details, ratings] = await Promise.all([
            getCourseById(id),
            checkEnrollment(user.uid, id),
            getCourseRatingDetails(id),
            getAllRatingsForCourse(id),
        ]);

        if (!fetchedCourse) {
            toast({ variant: 'destructive', title: 'Lỗi', description: 'Không tìm thấy khóa học.' });
            router.replace('/courses');
            return;
        }

        setCourse(fetchedCourse);
        setAllRatings(ratings);
        setRatingDetails(details);

        const canAccess = enrolled || role === 'admin' || (role === 'teacher' && fetchedCourse.createdBy === user.uid);
        setHasAccess(canAccess);

        if (canAccess) {
            const [lessonProgress, rating] = await Promise.all([
                getLessonProgressForCourse(user.uid, id),
                getUserRatingForCourse(user.uid, id),
            ]);
            setProgress(lessonProgress);
            setUserRating(rating?.value ?? null);
            setRatingComment(rating?.comment ?? '');
        }
    } catch (error) {
        console.error('Không thể tìm nạp khóa học hoặc trạng thái đăng ký:', error);
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể tải dữ liệu khóa học.' });
    } finally {
        setLoading(false);
    }
}, [id, user, role, router, toast]);

  useEffect(() => {
    if (!authLoading) {
        fetchCourseData();
    }
  }, [authLoading, fetchCourseData]);

  const handleOpenRatingDialog = (rating: number) => {
    setPendingRating(rating);
    setRatingDialogOpen(true);
  };
  
  const handleConfirmRating = async () => {
    if (!user || !course || pendingRating === null) return;
    setIsRating(true);
    setRatingDialogOpen(false);

    try {
      await rateCourse(user.uid, course.id, pendingRating, ratingComment);
      setUserRating(pendingRating);
      // After rating, refetch details and all ratings to update UI
      const [details, ratings] = await Promise.all([
        getCourseRatingDetails(course.id),
        getAllRatingsForCourse(course.id)
      ]);
      setRatingDetails(details);
      setAllRatings(ratings);

      toast({ title: "Cảm ơn bạn đã đánh giá!", description: `Bạn đã đánh giá khóa học này ${pendingRating} sao.` });
    } catch (error) {
      console.error("Rating failed:", error);
      toast({ variant: "destructive", title: "Đánh giá thất bại", description: "Không thể gửi đánh giá của bạn." });
    } finally {
      setIsRating(false);
      setPendingRating(null);
      // Do not clear comment so user can edit it if they re-rate
    }
  };


  const handleWithdraw = async () => {
    if (!user) return;
    try {
        await withdrawFromCourse(user.uid, id);
        toast({
            title: "Đã hủy đăng ký",
            description: "Bạn đã hủy đăng ký khỏi khóa học thành công.",
        });
        router.push('/courses');
    } catch (error) {
        console.error("Rút lui thất bại:", error);
        toast({
            variant: "destructive",
            title: "Hủy đăng ký thất bại",
            description: "Không thể hủy đăng ký khỏi khóa học.",
        });
    }
  };

  const getLevelVariant = (level: Course['level']) => {
    switch(level) {
        case 'beginner': return 'secondary';
        case 'intermediate': return 'default';
        case 'advanced': return 'destructive';
        default: return 'outline';
    }
  }

  const renderModuleIcon = (type: Module['type']) => {
    switch (type) {
      case 'text':
        return <Type className="h-5 w-5 mr-3 text-primary" />;
      case 'videoUrl':
        return <LinkIcon className="h-5 w-5 mr-3 text-primary" />;
      case 'videoUpload':
        return <VideoIcon className="h-5 w-5 mr-3 text-primary" />;
      case 'file':
        return <FileIcon className="h-5 w-5 mr-3 text-primary" />;
      default:
        return null;
    }
  }
  
  const completedModules = course ? course.modules.filter(m => progress.get(`${course.id}_${slugify(m.title)}`)?.completed).length : 0;
  const totalModules = course ? course.modules.length : 0;
  const progressPercentage = totalModules > 0 ? (completedModules / totalModules) * 100 : 0;

  const nextLessonData = useMemo(() => {
    if (!course || !course.modules || course.modules.length === 0) {
      return { slug: null, isCompleted: false };
    }
  
    // Find the last viewed lesson
    let lastViewedProgress: LessonProgress | null = null;
    if (progress.size > 0) {
      lastViewedProgress = Array.from(progress.values()).reduce((latest, current) => {
        return !latest || current.updatedAt > latest.updatedAt ? current : latest;
      });
    }
  
    if (!lastViewedProgress) {
      // User hasn't started yet, so the "next" is the first lesson
      return { slug: slugify(course.modules[0].title), isCompleted: false };
    }
  
    const lastViewedLessonId = lastViewedProgress.lessonId;
    const lastViewedLesson = course.modules.find(m => slugify(m.title) === lastViewedLessonId);
    
    if (!lastViewedLesson) {
        // Fallback to first lesson if something is weird
        return { slug: slugify(course.modules[0].title), isCompleted: false };
    }

    const isLastViewedCompleted = progress.get(`${course.id}_${lastViewedLessonId}`)?.completed || false;
  
    if (isLastViewedCompleted) {
      const currentIndex = course.modules.findIndex(m => m.title === lastViewedLesson.title);
      const nextIndex = currentIndex + 1;
      if (nextIndex < course.modules.length) {
        // If the last viewed was completed, move to the next one
        return { slug: slugify(course.modules[nextIndex].title), isCompleted: false };
      } else {
        // They completed the last lesson of the course
        return { slug: slugify(lastViewedLesson.title), isCompleted: true };
      }
    } else {
      // If the last viewed was not completed, stay on it
      return { slug: slugify(lastViewedLesson.title), isCompleted: false };
    }
  
  }, [progress, course]);


  if (loading || authLoading) {
    return (
        <div className="space-y-6 max-w-4xl mx-auto">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-48 w-full" />
            <div className="space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
            </div>
        </div>
    );
  }

  if (!course) {
    return (
        <div className="text-center">
          <p>Không tìm thấy khóa học.</p>
          <Button onClick={() => router.push('/courses')} className="mt-4">
              Trở lại các khóa học
          </Button>
        </div>
      );
  }
  
  if (!hasAccess) {
    return (
      <div className="text-center max-w-4xl mx-auto">
         <Card className="flex flex-col items-center justify-center p-8 text-center">
            <Lock className="w-16 h-16 text-primary mb-4" />
            <CardTitle className="text-2xl mb-2">Truy cập bị từ chối</CardTitle>
            <CardDescription className="mb-6">Bạn phải đăng ký khóa học này để xem nội dung của nó.</CardDescription>
            <Button onClick={() => router.push('/courses')}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Trở lại các khóa học
            </Button>
        </Card>
      </div>
    );
  }
  
  return (
    <>
    <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-4">
            <Button variant="ghost" onClick={() => router.push('/courses')}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Trở lại tất cả các khóa học
            </Button>
            
            {hasAccess && role ==='user' && (
              <AlertDialog>
                  <AlertDialogTrigger asChild>
                      <Button variant="destructive">
                          <LogOut className="mr-2 h-4 w-4" /> Hủy đăng ký
                      </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                      <AlertDialogHeader>
                      <AlertDialogTitle>Bạn có chắc chắn muốn hủy đăng ký?</AlertDialogTitle>
                      <AlertDialogDescription>
                          Bạn sẽ mất quyền truy cập vào nội dung khóa học này. Bạn có thể đăng ký lại sau nếu muốn.
                      </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                      <AlertDialogCancel>Hủy</AlertDialogCancel>
                      <AlertDialogAction
                          onClick={handleWithdraw}
                          className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                      >
                          Xác nhận
                      </AlertDialogAction>
                      </AlertDialogFooter>
                  </AlertDialogContent>
              </AlertDialog>
            )}
        </div>

        <Card className="overflow-hidden">
            {course.videoUrl && (
                <div className="aspect-video w-full bg-black">
                    <video controls src={course.videoUrl} className="w-full h-full object-contain">
                        Trình duyệt của bạn không hỗ trợ thẻ video.
                    </video>
                </div>
            )}
            <CardHeader>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-2">
                    <Badge variant={getLevelVariant(course.level)} className="capitalize w-fit">{course.level}</Badge>
                    <button onClick={() => setRatingsListOpen(true)} className="flex items-center gap-1 hover:opacity-80 transition-opacity">
                        <StarIcon />
                        <span className="font-bold text-[10px] leading-[170%] text-foreground">{ratingDetails.averageRating?.toFixed(1) ?? 'Mới'}</span>
                        <span className="text-xs text-muted-foreground underline">({ratingDetails.ratingCount ?? 0} đánh giá)</span>
                    </button>
                </div>

                <CardTitle className="text-4xl font-bold font-headline">{course.title}</CardTitle>
                <CardDescription
                    className="text-lg prose dark:prose-invert max-w-none"
                    dangerouslySetInnerHTML={{ __html: course.description }}
                  />
            </CardHeader>
            <CardContent className="space-y-8">
                <div className="mb-6 space-y-4">
                    <div className="flex justify-between items-center text-sm text-muted-foreground">
                        <span>Tiến độ khóa học</span>
                        <span>{completedModules} / {totalModules} {t('modules')}</span>
                    </div>
                    <Progress value={progressPercentage} className="w-full" />
                    {nextLessonData.slug && progressPercentage < 100 && (
                        <div className="flex justify-center">
                            <Button asChild>
                                <Link href={`/courses/${id}/lessons/${nextLessonData.slug}`}>
                                    <PlayCircle className="mr-2 h-5 w-5" />
                                    {progressPercentage > 0 ? t('continue_lesson') : t('start_lesson')}
                                </Link>
                            </Button>
                        </div>
                    )}
                </div>

                {progressPercentage === 100 && (
                  <div className="my-6 p-4 bg-green-100 dark:bg-green-900/50 border border-green-200 dark:border-green-800 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center">
                            <Award className="h-8 w-8 text-green-600 dark:text-green-400 mr-4" />
                            <div>
                                <h4 className="font-bold text-green-800 dark:text-green-200">Chúc mừng!</h4>
                                <p className="text-sm text-green-700 dark:text-green-300">Bạn đã hoàn thành khóa học này.</p>
                            </div>
                        </div>
                        <Button asChild className="bg-green-600 hover:bg-green-700 text-white flex-shrink-0">
                            <Link href={`/courses/${id}/certificate`}>
                                <Award className="mr-2 h-4 w-4" />
                                Lấy chứng chỉ
                            </Link>
                        </Button>
                    </div>
                )}
                
                <div className="my-6 p-4 bg-muted/50 rounded-lg">
                    <h4 className="font-semibold text-center mb-2">Đánh giá khóa học này</h4>
                    <div className="flex justify-center items-center gap-1" onMouseLeave={() => setHoverRating(0)}>
                        {[1,2,3,4,5].map(star => (
                            <button key={star} onClick={() => handleOpenRatingDialog(star)} disabled={isRating}>
                                <StarIcon className={cn("w-8 h-8 transition-colors text-muted-foreground", 
                                    (hoverRating >= star || (userRating ?? 0) >= star) 
                                    && "text-[#FFC700]"
                                )}
                                onMouseEnter={() => setHoverRating(star)}
                                />
                            </button>
                        ))}
                    </div>
                    <p className="text-center text-xs text-muted-foreground mt-2">
                        {userRating ? `Bạn đã đánh giá khóa học này ${userRating} sao.` : 'Chia sẻ ý kiến của bạn với những người học khác.'}
                    </p>
                </div>
                
                <div>
                  <h3 className="text-2xl font-semibold mb-4 border-t pt-6">Nội dung khóa học</h3>
                  <div className="border rounded-md">
                      <ul className="divide-y">
                          {course.modules.map((module, index) => {
                              const lessonId = `${course.id}_${slugify(module.title)}`;
                              const isCompleted = progress.get(lessonId)?.completed || false;
                              return (
                                  <li key={index} className="transition-colors hover:bg-muted/50">
                                      <Link href={`/courses/${course.id}/lessons/${slugify(module.title)}`} className="flex items-center p-4">
                                          {isCompleted ? <CheckCircle className="h-5 w-5 mr-4 text-green-500" /> : <Circle className="h-5 w-5 mr-4 text-muted-foreground" />}
                                          <div className="flex-1">
                                              <div className="flex items-center">
                                                  {renderModuleIcon(module.type)}
                                                  <span className={cn('font-medium', isCompleted ? 'text-muted-foreground' : '')}>
                                                      {`${t('module')} ${index + 1}: ${module.title}`}
                                                  </span>
                                              </div>
                                          </div>
                                          <ChevronRight className="h-5 w-5 text-muted-foreground" />
                                      </Link>
                                  </li>
                              )
                          })}
                      </ul>
                  </div>
                </div>

                <div className="border-t pt-8">
                  <CommentsSection courseId={id} />
                </div>
            </CardContent>
        </Card>
    </div>
    <CourseRatingsDialog
        isOpen={isRatingsListOpen}
        onOpenChange={setRatingsListOpen}
        ratings={allRatings}
        courseTitle={course.title}
      />
    <AlertDialog open={isRatingDialogOpen} onOpenChange={setRatingDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Để lại bình luận</AlertDialogTitle>
            <AlertDialogDescription>
              Cảm ơn bạn đã đánh giá {pendingRating} sao. Vui lòng để lại bình luận chi tiết để giúp chúng tôi cải thiện.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid w-full gap-1.5">
            <Label htmlFor="rating-comment">Bình luận của bạn</Label>
            <Textarea
              id="rating-comment"
              placeholder="Suy nghĩ của bạn về khóa học này là gì?"
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              className="min-h-[100px]"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Bỏ qua</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRating}>Gửi đánh giá</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    {hasAccess && <AssistantFAB contextType="course" course={course} />}
    </>
  );
}
