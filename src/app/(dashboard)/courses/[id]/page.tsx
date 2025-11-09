

'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useRouter, usePathname, useSearchParams } from 'next/navigation';
import { getCourseById, Course, Module, checkEnrollment, withdrawFromCourse, getLessonProgressForCourse, LessonProgress, rateCourse, getUserRatingForCourse, getCourseRatingDetails, getAllRatingsForCourse, RatingWithUser, getEnrollmentCountForCourse } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, ArrowLeft, Lock, LogOut, CheckCircle, Circle, ChevronRight, Award, PlayCircle, Users, ListOrdered } from 'lucide-react';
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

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
  const [enrollmentCount, setEnrollmentCount] = useState(0);
  const [isRating, setIsRating] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const { t, language } = useTranslation();
  
  const [isRatingDialogOpen, setRatingDialogOpen] = useState(false);
  const [isRatingsListOpen, setRatingsListOpen] = useState(false);
  const [pendingRating, setPendingRating] = useState<number | null>(null);
  const [ratingComment, setRatingComment] = useState('');

  useEffect(() => {
    if (loading) return; // Do not scroll while loading data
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
  }, [loading, pathname, searchParams]); // Rerun when page path or search params changes

  const fetchCourseData = useCallback(async () => {
    if (!user || !id) return;

    setLoading(true);
    try {
        const [fetchedCourse, enrolled, details, ratings, enrollments] = await Promise.all([
            getCourseById(id),
            checkEnrollment(user.uid, id),
            getCourseRatingDetails(id),
            getAllRatingsForCourse(id),
            getEnrollmentCountForCourse(id),
        ]);

        if (!fetchedCourse) {
            toast({ variant: 'destructive', title: 'Lỗi', description: 'Không tìm thấy khóa học.' });
            router.replace('/courses');
            return;
        }

        setCourse(fetchedCourse);
        setAllRatings(ratings);
        setRatingDetails(details);
        setEnrollmentCount(enrollments);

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

      toast({ title: t('rating_thank_you'), description: t('rating_thank_you_desc', {rating: pendingRating}) });
    } catch (error) {
      console.error("Rating failed:", error);
      toast({ variant: "destructive", title: t('rating_failed'), description: t('rating_failed_desc') });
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
            title: t('withdrawn_success'),
            description: t('withdrawn_success_desc'),
        });
        router.push('/courses');
    } catch (error) {
        console.error("Rút lui thất bại:", error);
        toast({
            variant: "destructive",
            title: t('withdraw_failed'),
            description: t('withdraw_failed_desc'),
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
  
  const completedModules = course ? course.modules.filter(m => {
    const titleVi = typeof m.title === 'object' ? m.title.vi : m.title;
    return progress.get(`${course.id}_${slugify(titleVi)}`)?.completed
  }).length : 0;
  const totalModules = course ? course.modules.length : 0;
  const progressPercentage = totalModules > 0 ? (completedModules / totalModules) * 100 : 0;

  const nextLessonData = useMemo(() => {
    if (!course || !course.modules || course.modules.length === 0) {
      return { slug: null, isCompleted: false };
    }
    
    // Find the first module that is NOT completed
    const firstUncompletedModule = course.modules.find(module => {
      const titleVi = typeof module.title === 'object' ? module.title.vi : module.title;
      const lessonId = `${course.id}_${slugify(titleVi)}`;
      return !progress.get(lessonId)?.completed;
    });
  
    // If we found an uncompleted lesson, that's our next lesson.
    if (firstUncompletedModule) {
      const titleVi = typeof firstUncompletedModule.title === 'object' ? firstUncompletedModule.title.vi : firstUncompletedModule.title;
      return { slug: slugify(titleVi), isCompleted: false };
    }
  
    // If all lessons are completed, the course is finished.
    // Point to the first lesson as a review starting point.
    const firstModuleTitleVi = typeof course.modules[0].title === 'object' ? course.modules[0].title.vi : course.modules[0].title;
    return { slug: slugify(firstModuleTitleVi), isCompleted: true };
  }, [progress, course]);

  const displayTitle = course ? (typeof course.title === 'object' ? course.title[language] : course.title) : '';
  const displayDescription = course ? (typeof course.description === 'object' ? course.description[language] : course.description) : '';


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
          <p>{t('course_not_found')}</p>
          <Button onClick={() => router.push('/courses')} className="mt-4">
              {t('back_to_courses')}
          </Button>
        </div>
      );
  }
  
  if (!hasAccess) {
    return (
      <div className="text-center max-w-4xl mx-auto">
         <Card className="flex flex-col items-center justify-center p-8 text-center">
            <Lock className="w-16 h-16 text-primary mb-4" />
            <CardTitle className="text-2xl mb-2">{t('access_denied')}</CardTitle>
            <CardDescription className="mb-6">{t('must_be_enrolled')}</CardDescription>
            <Button onClick={() => router.push('/courses')}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('back_to_courses')}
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
                {t('back_to_courses')}
            </Button>
            
            {hasAccess && role ==='user' && (
              <AlertDialog>
                  <AlertDialogTrigger asChild>
                      <Button variant="destructive">
                          <LogOut className="mr-2 h-4 w-4" /> {t('withdraw')}
                      </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                      <AlertDialogHeader>
                      <AlertDialogTitle>{t('are_you_sure_withdraw')}</AlertDialogTitle>
                      <AlertDialogDescription>
                          {t('withdraw_description')}
                      </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                      <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                      <AlertDialogAction
                          onClick={handleWithdraw}
                          className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                      >
                          {t('confirm_withdraw')}
                      </AlertDialogAction>
                      </AlertDialogFooter>
                  </AlertDialogContent>
              </AlertDialog>
            )}
        </div>

        <Card className="overflow-hidden bg-[rgba(255,255,255,0.5)] dark:bg-card/50 border border-white shadow-tab-shadow">
            {course.videoUrl && (
                <div className="aspect-video w-full bg-black">
                    <video controls src={course.videoUrl} className="w-full h-full object-contain">
                        {t('video_not_supported')}
                    </video>
                </div>
            )}
            <CardHeader>
                <div className="flex items-center gap-2 mb-1">
                    <Badge variant={getLevelVariant(course.level)}>{t(`${course.level}_level`)}</Badge>
                </div>
                <CardTitle className="text-lg font-bold leading-snug capitalize">{displayTitle}</CardTitle>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-muted-foreground">
                    <button onClick={() => setRatingsListOpen(true)} className="flex items-center gap-1.5 hover:opacity-80 transition-opacity">
                        <span className="font-bold text-base text-yellow-500">{ratingDetails.averageRating?.toFixed(1) ?? t('new_rating')}</span>
                        <div className="flex items-center gap-0.5">
                        {[...Array(5)].map((_, i) => (
                            <StarIcon key={i} className={cn('w-4 h-4', i < Math.round(ratingDetails.averageRating) ? 'text-yellow-400' : 'text-gray-300')} />
                        ))}
                        </div>
                        <span className="ml-1">({ratingDetails.ratingCount ?? 0} {t('reviews')})</span>
                    </button>
                    <span className="flex items-center gap-1.5"><Users className="w-4 h-4" /> {enrollmentCount} {t('students')}</span>
                    <span className="flex items-center gap-1.5"><ListOrdered className="w-4 h-4" /> {course.modules.length} {t('modules')}</span>
                </div>
            </CardHeader>
            <CardContent>
                <Tabs defaultValue="description" className="w-full">
                    <TabsList className="grid w-full grid-cols-3 bg-muted/80 backdrop-blur-sm rounded-[14px]">
                        <TabsTrigger value="description" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">
                            {t('description')}
                        </TabsTrigger>
                        <TabsTrigger value="lessons" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">
                            {t('modules')}
                        </TabsTrigger>
                        <TabsTrigger value="reviews" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">
                            {t('reviews')}
                        </TabsTrigger>
                    </TabsList>
                    <TabsContent value="description" className="pt-6">
                        <div
                            className="prose dark:prose-invert max-w-none text-base leading-[170%]"
                            dangerouslySetInnerHTML={{ __html: displayDescription }}
                        />

                        <div className="my-6 space-y-4">
                            <div className="flex justify-between items-center text-sm text-muted-foreground">
                                <span>{t('course_progress')}</span>
                                <span>{t('modules_completed', {completed: completedModules, total: totalModules})}</span>
                            </div>
                            <Progress value={progressPercentage} className="w-full" />
                            {nextLessonData.slug && (
                                <div className="flex justify-center">
                                    <Button asChild>
                                        <Link href={`/courses/${id}/lessons/${nextLessonData.slug}`}>
                                            <PlayCircle className="mr-2 h-5 w-5" />
                                            {progressPercentage > 0 ? (nextLessonData.isCompleted ? t('review_course') : t('continue_lesson')) : t('start_lesson')}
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
                                        <h4 className="font-bold text-green-800 dark:text-green-200">{t('congratulations')}</h4>
                                        <p className="text-sm text-green-700 dark:text-green-300">{t('course_complete')}</p>
                                    </div>
                                </div>
                                <Button asChild className="bg-green-600 hover:bg-green-700 text-white flex-shrink-0">
                                    <Link href={`/courses/${id}/certificate`}>
                                        <Award className="mr-2 h-4 w-4" />
                                        {t('get_your_certificate')}
                                    </Link>
                                </Button>
                            </div>
                        )}
                        
                        <div className="my-6 p-4 bg-muted/50 rounded-lg">
                            <h4 className="font-semibold text-center mb-2">{t('rate_this_course')}</h4>
                            <div className="flex justify-center items-center gap-2" onMouseLeave={() => setHoverRating(0)}>
                                {[1,2,3,4,5].map(star => (
                                    <button key={star} onClick={() => handleOpenRatingDialog(star)} disabled={isRating}>
                                        <StarIcon className={cn("w-8 h-8 transition-colors text-muted-foreground", 
                                            (hoverRating >= star || (userRating ?? 0) >= star) 
                                            && "text-yellow-500"
                                        )}
                                        onMouseEnter={() => setHoverRating(star)}
                                        />
                                    </button>
                                ))}
                            </div>
                            <p className="text-center text-xs text-muted-foreground mt-2">
                                {userRating ? t('you_rated_this_course', {rating: userRating}) : t('share_your_opinion')}
                            </p>
                        </div>
                    </TabsContent>
                    <TabsContent value="lessons" className="pt-6">
                        <div className="border rounded-md">
                            <ul className="divide-y">
                                {course.modules.map((module, index) => {
                                    const title = typeof module.title === 'object' ? module.title[language] : module.title;
                                    const titleVi = typeof module.title === 'object' ? module.title.vi : module.title;
                                    const lessonSlug = slugify(titleVi);
                                    const lessonId = `${course.id}_${lessonSlug}`;
                                    const isCompleted = progress.get(lessonId)?.completed || false;
                                    return (
                                        <li key={index} className="transition-colors hover:bg-muted/50">
                                            <Link href={`/courses/${course.id}/lessons/${lessonSlug}`} className="flex items-center p-4">
                                                {isCompleted ? <CheckCircle className="h-5 w-5 mr-4 text-green-500" /> : <Circle className="h-5 w-5 mr-4 text-muted-foreground" />}
                                                <div className="flex-1">
                                                    <div className="flex items-center">
                                                        {renderModuleIcon(module.type)}
                                                        <span className={cn('font-medium text-sm', isCompleted ? 'text-muted-foreground' : '')}>
                                                            {t('module')} {index + 1}: {title}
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
                    </TabsContent>
                    <TabsContent value="reviews" className="pt-6">
                        <CommentsSection courseId={id} />
                    </TabsContent>
                </Tabs>
            </CardContent>
        </Card>
    </div>
    <CourseRatingsDialog
        isOpen={isRatingsListOpen}
        onOpenChange={setRatingsListOpen}
        ratings={allRatings}
        courseTitle={displayTitle}
      />
    <AlertDialog open={isRatingDialogOpen} onOpenChange={setRatingDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('leave_a_comment')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('thank_you_for_rating', {rating: pendingRating})}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid w-full gap-1.5">
            <Label htmlFor="rating-comment">{t('your_comment')}</Label>
            <Textarea
              id="rating-comment"
              placeholder={t('what_are_your_thoughts')}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              className="min-h-[100px]"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('skip')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRating}>{t('submit_rating')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    {hasAccess && <AssistantFAB contextType="course" course={course} className="bottom-6 md:bottom-6" />}
    </>
  );
}

    

    









