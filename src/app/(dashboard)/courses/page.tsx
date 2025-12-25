

'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { getAllCourses, Course, enrollInCourse, getUserEnrolledCourses, getCourseRatingDetails, getCourseById } from '@/firebase/courses';
import { getCourseFlowById, getAllCourseFlows } from '@/firebase/course-flows';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Loader2, Search, CheckCircle, ArrowRight } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Image from 'next/image';
import { StarIcon } from '@/components/icons/star-icon';
import { useTranslation } from '@/hooks/use-translation';

type CourseWithRating = Course & { averageRating: number; ratingCount: number };
type CourseWithRequirements = CourseWithRating & { hasEnrollmentRequirements: boolean };


export default function CoursesPage() {
  const [allCourses, setAllCourses] = useState<CourseWithRequirements[]>([]);
  const { user, loading: authLoading, enrolledCourseIds, fetchEnrolledCourses } = useAuth();
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [enrolling, setEnrolling] = useState<string | null>(null);
  
  const { t, language } = useTranslation();
  const { toast } = useToast();
  const router = useRouter();

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const [fetchedCourses, fetchedFlows] = await Promise.all([
        getAllCourses(),
        getAllCourseFlows()
      ]);

      const flowsWithBeforeEnroll = new Set(
          fetchedFlows
              .filter(flow => flow.triggerGroups.some(tg => tg.triggerType === 'before-enroll' && tg.actions.length > 0))
              .map(flow => flow.id)
      );

      const coursesWithRatings = await Promise.all(
        fetchedCourses.map(async (course) => {
            const ratingDetails = await getCourseRatingDetails(course.id);
            const hasRequirements = course.courseFlowId ? flowsWithBeforeEnroll.has(course.courseFlowId) : false;
            return {
                ...course,
                averageRating: ratingDetails.averageRating,
                ratingCount: ratingDetails.ratingCount,
                hasEnrollmentRequirements: hasRequirements
            };
        })
      );
      setAllCourses(coursesWithRatings);
    } catch (error) {
      console.error('Không thể tìm nạp khóa học:', error);
      toast({
        variant: 'destructive',
        title: t('error_loading_course_data'),
        description: t('error_loading_course_data_desc'),
      });
    } finally {
      setLoading(false);
    }
  }, [toast, t]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);


  const getTranslation = (field: string | { vi: string, en: string }, lang: 'vi' | 'en') => {
    if (typeof field === 'string') return field;
    return field[lang] || field.vi;
  };

  const filteredCourses = useMemo(() => {
    const lowercasedQuery = searchTerm.toLowerCase();
    return allCourses.filter(course =>
      getTranslation(course.title, language).toLowerCase().includes(lowercasedQuery) ||
      getTranslation(course.description, language).toLowerCase().includes(lowercasedQuery) ||
      course.level.toLowerCase().includes(lowercasedQuery)
    );
  }, [searchTerm, allCourses, language]);

  const myCourses = useMemo(() => {
    return filteredCourses.filter(course => enrolledCourseIds.has(course.id));
  }, [filteredCourses, enrolledCourseIds]);


  const handleEnroll = async (courseId: string) => {
    if (!user) {
        toast({ variant: "destructive", title: t('not_logged_in_error'), description: t('must_log_in_to_enroll') });
        return;
    }
    setEnrolling(courseId);
    try {
        const course = await getCourseById(courseId);
        if (course?.courseFlowId) {
            const flow = await getCourseFlowById(course.courseFlowId);
            const beforeEnrollTrigger = flow?.triggerGroups.find(tg => tg.triggerType === 'before-enroll');
            if (beforeEnrollTrigger && beforeEnrollTrigger.actions.length > 0) {
                const firstAction = beforeEnrollTrigger.actions[0];
                if (firstAction.type === 'quiz' && firstAction.config?.quizId) {
                    router.push(`/quiz/${firstAction.config.quizId}?courseId=${courseId}`);
                    return;
                }
                if (firstAction.type === 'book-appointment') {
                    router.push(`/appointment/book?courseId=${courseId}&flowId=${course.courseFlowId}`);
                    return;
                }
            }
        }

        // If no flow or no pre-enroll quiz/appointment, enroll directly
        await enrollInCourse(user.uid, courseId);
        await fetchEnrolledCourses(); // Refresh enrolled courses in context
        toast({ title: t('enrolled_success'), description: t('enrolled_success_desc') });
        router.push(`/courses/${courseId}`);
    } catch (error) {
        console.error("Đăng ký không thành công:", error);
        toast({ variant: "destructive", title: t('enroll_failed'), description: t('enroll_failed_desc') });
    } finally {
        setEnrolling(null);
    }
  }

  const getLevelVariant = (level: Course['level']) => {
    switch (level) {
      case 'beginner': return 'secondary';
      case 'intermediate': return 'default';
      case 'advanced': return 'destructive';
      default: return 'outline';
    }
  };
  
  const CourseGrid = ({ courses }: { courses: CourseWithRequirements[] }) => {
    if (loading || authLoading) {
       return (
            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
                <Card key={i}>
                <CardHeader>
                    <Skeleton className="h-40 w-full rounded-lg" />
                </CardHeader>
                <CardContent className="space-y-4">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                </CardContent>
                <CardFooter>
                    <Skeleton className="h-10 w-full" />
                </CardFooter>
                </Card>
            ))}
            </div>
       );
    }

    if (courses.length === 0) {
        return (
             <Card>
                <CardContent className="h-48 flex items-center justify-center text-center">
                    <p className="text-muted-foreground">{t('no_courses_found_search')}</p>
                </CardContent>
            </Card>
        )
    }

    return (
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {courses.map((course) => {
            const title = getTranslation(course.title, language);
            const description = getTranslation(course.description, language);
            return (
              <Card key={course.id} className="h-full flex flex-col transition-all duration-200 hover:shadow-lg hover:border-primary bg-white/50">
                  <CardHeader className="p-0">
                    <div className="aspect-video w-full rounded-t-lg overflow-hidden bg-muted flex items-center justify-center relative">
                      <Image
                          src={course.thumbnailUrl || `https://picsum.photos/seed/${course.id}/400/225`}
                          alt={title}
                          fill
                          className="object-cover"
                          data-ai-hint="online course"
                      />
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col flex-1 p-4">
                      <div className="flex items-center justify-between mb-2">
                          <Badge variant={getLevelVariant(course.level)} className="capitalize">{t(`${course.level}_level`)}</Badge>
                          <div className="flex items-center gap-1">
                              <StarIcon />
                              <span className="font-bold text-[10px] leading-[170%] text-foreground">{course.averageRating?.toFixed(1) ?? t('new_rating')}</span>
                              <span className="text-xs text-muted-foreground">({course.ratingCount ?? 0})</span>
                          </div>
                      </div>
                    <h3 className="font-normal text-sm leading-snug transition-colors line-clamp-2 mb-2">{title}</h3>
                    <div
                      className="mt-1 overflow-hidden line-clamp-3 text-sm flex-grow prose dark:prose-invert max-w-none text-muted-foreground max-h-[60px]"
                      dangerouslySetInnerHTML={{ __html: description }}
                    />
                  </CardContent>
                  <CardFooter>
                      {enrolledCourseIds.has(course.id) ? (
                          <Button asChild className="w-full" variant="outline">
                              <Link href={`/courses/${course.id}`}>
                                  <CheckCircle className="mr-2 h-4 w-4" /> {t('view_course')}
                              </Link>
                          </Button>
                      ) : (
                          <Button className="w-full" onClick={() => handleEnroll(course.id)} disabled={enrolling === course.id}>
                              {enrolling === course.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-2 h-4 w-4" />}
                              {course.hasEnrollmentRequirements ? 'Yêu cầu để đăng ký' : t('enroll')}
                          </Button>
                      )}
                  </CardFooter>
              </Card>
            )
        })}
        </div>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-headline">{t('discover_our_courses')}</CardTitle>
          <CardDescription>{t('browse_course_catalog')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative mb-4 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('search_courses')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 w-full"
            />
          </div>
        </CardContent>
      </Card>
      
        <Tabs defaultValue="all" className="w-full">
            <TabsList className="grid w-full grid-cols-2 max-w-md bg-muted/80 backdrop-blur-sm rounded-[14px]">
                <TabsTrigger value="all" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('all_courses')}</TabsTrigger>
                <TabsTrigger value="my-courses" className="text-[10px] font-semibold uppercase leading-normal px-2 py-2.5 h-auto data-[state=active]:bg-tab-active-bg data-[state=active]:text-foreground data-[state=active]:rounded-[10px] data-[state=active]:border data-[state=active]:border-white data-[state=active]:shadow-tab-shadow">{t('my_courses')}</TabsTrigger>
            </TabsList>
            <TabsContent value="all" className="mt-6">
                <CourseGrid courses={filteredCourses} />
            </TabsContent>
            <TabsContent value="my-courses" className="mt-6">
                 <CourseGrid courses={myCourses} />
            </TabsContent>
        </Tabs>
    </div>
  );
}


