'use client';
import { useAuth } from '@/hooks/use-auth';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { getEnrolledCoursesWithProgress, CourseWithProgress, getAllCourses, getCourseRatingDetails, enrollInCourse } from '@/firebase/courses';
import { getPublicLearningPaths, LearningPath, getAllLearningPathsForStaff } from '@/firebase/learning-paths';
import { Skeleton } from '../ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { Button } from '../ui/button';
import Link from 'next/link';
import { ArrowRight, Star, Sparkles, BookCheck } from 'lucide-react';
import { Course } from '@/firebase/courses';
import { EnrolledCourseCard, DiscoveryCourseCard, PopupDisplayDialog } from './course-carousel';
import { useRouter } from 'next/navigation';
import { ShapeDeco } from '../shape-deco';
import { recommendCourses } from '@/ai/flows/recommend-courses-flow';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../ui/card';
import type { UserProfile } from '@/firebase/auth';
import { useTranslation } from '@/hooks/use-translation';
import { cn } from '@/lib/utils';
import { CourseFlow, getAllCourseFlows } from '@/firebase/course-flows';
import { CourseWithRequirements } from '@/app/(dashboard)/courses/page';
import { checkAndEnrollUserAfterSubmission } from '@/firebase/quizzes';
import { getPopupById, Popup } from '@/firebase/popups';


type CourseWithRating = Course & { averageRating: number; ratingCount: number };

const ageRanges = ["under-25", "25-35", "over-35"];
const experiences = ["under-1", "1-2", "3", "over-3"];
const professions = ["nursing", "companion", "nanny", "doctor", "other"];

export function UserDashboard() {
  const { user, profile, loading: authLoading, enrolledCourses, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const [allLearningPaths, setAllLearningPaths] = useState<LearningPath[]>([]);
  const [recommendedCourses, setRecommendedCourses] = useState<CourseWithRequirements[]>([]);
  const [aiRecommendedCourses, setAiRecommendedCourses] = useState<CourseWithRequirements[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAiLoading, setIsAiLoading] = useState(true);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [suggestedLearningPath, setSuggestedLearningPath] = useState<LearningPath | null>(null);
  const [learningPathCourses, setLearningPathCourses] = useState<Course[]>([]);
  const [learningPathDeclined, setLearningPathDeclined] = useState(false);
  
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [activePopup, setActivePopup] = useState<Popup | null>(null);
  const [popupCourseContext, setPopupCourseContext] = useState<string | null>(null);


  const router = useRouter();

  useEffect(() => {
    // Check localStorage once on component mount
    setLearningPathDeclined(localStorage.getItem('learningPathDeclined') === 'true');
  }, []);

  const findMatchingPath = useCallback((paths: LearningPath[], profileData: UserProfile | null): LearningPath | null => {
    if (!profileData) return null;

    for (const path of paths) {
      const { targetCriteria } = path;
      let hasCriteria = false;
      let isMatched = false;
  
      if (targetCriteria.ageRanges && targetCriteria.ageRanges.length > 0) {
        hasCriteria = true;
        if (profileData.ageRange && targetCriteria.ageRanges.includes(profileData.ageRange)) {
          isMatched = true;
        }
      }
  
      if (!isMatched && targetCriteria.experiences && targetCriteria.experiences.length > 0) {
        hasCriteria = true;
        if (profileData.experience && targetCriteria.experiences.includes(profileData.experience)) {
          isMatched = true;
        }
      }
  
      if (!isMatched && targetCriteria.professions && targetCriteria.professions.length > 0) {
        hasCriteria = true;
        if (profileData.profession && targetCriteria.professions.includes(profileData.profession)) {
          isMatched = true;
        }
      }
      
      if (hasCriteria && isMatched) {
        return path;
      }
    }
    return null;
  }, []);

  useEffect(() => {
    async function fetchAllData() {
        if (!user || !profile) { // Wait for profile to be loaded
          if (!authLoading) setLoading(false);
          return;
        };

        setLoading(true);
        setIsAiLoading(true);
        try {
            const [allCoursesData, allPaths, allFlows] = await Promise.all([
                getAllCourses(),
                getPublicLearningPaths(),
                getAllCourseFlows(),
            ]);

            const flowsById = new Map<string, CourseFlow>(allFlows.map(f => [f.id, f]));
            
            const coursesWithRequirements = await Promise.all(
              allCoursesData.map(async (course) => {
                  const ratingDetails = await getCourseRatingDetails(course.id);
                  let hasRequirements = false;
                  let requirements: { triggerType: string; actions: { type: string; config?: any }[] }[] = [];

                  if (course.courseFlowId) {
                      const flow = flowsById.get(course.courseFlowId);
                      const beforeEnrollTrigger = flow?.triggerGroups.find(tg => tg.triggerType === 'before-enroll');
                      if (flow && beforeEnrollTrigger && beforeEnrollTrigger.actions.length > 0) {
                          hasRequirements = true;
                          requirements = flow.triggerGroups;
                      }
                  }
                  
                  return {
                      ...course,
                      ...ratingDetails,
                      hasEnrollmentRequirements: hasRequirements,
                      enrollmentRequirements: requirements,
                  };
              })
            );
    
            setAllLearningPaths(allPaths);
    
            const enrolledIds = new Set(enrolledCourses.map(c => c.id));
            const availableForRecommendation = coursesWithRequirements.filter(c => !enrolledIds.has(c.id));
            setRecommendedCourses(availableForRecommendation);
            
            // --- Learning Path Logic ---
            if (!learningPathDeclined && enrolledCourses.length === 0 && profile.onboardingCompleted) {
                const matchedPath = findMatchingPath(allPaths, profile);
                if (matchedPath) {
                    const pathCourses = coursesWithRequirements.filter(c => matchedPath.courseIds.includes(c.id));
                    if (pathCourses.length > 0) {
                        setSuggestedLearningPath(matchedPath);
                        setLearningPathCourses(pathCourses);
                    }
                }
            }

            // AI recommendations are now fetched asynchronously after initial render
            if (availableForRecommendation.length > 0) {
                const enrolledForAI = enrolledCourses.map(c => ({ 
                    id: c.id, 
                    title: typeof c.title === 'object' ? c.title[language] : c.title, 
                    description: typeof c.description === 'object' ? c.description[language] : c.description, 
                    level: c.level 
                }));
                const allForAI = availableForRecommendation.map(c => ({ 
                    id: c.id, 
                    title: typeof c.title === 'object' ? c.title[language] : c.title, 
                    description: typeof c.description === 'object' ? c.description[language] : c.description, 
                    level: c.level 
                }));
              
              recommendCourses({
                enrolledCourses: enrolledForAI.length > 0 ? enrolledForAI : [],
                allCourses: allForAI,
                count: 4,
              }).then(aiResults => {
                const aiResultIds = new Set(aiResults.map(r => r.id));
                const fullAiCourses = availableForRecommendation.filter(c => aiResultIds.has(c.id));
                setAiRecommendedCourses(fullAiCourses);
              }).catch(aiError => {
                  console.error("AI recommendation failed:", aiError);
                  // Fallback to simple recommendation
                  setAiRecommendedCourses(availableForRecommendation.slice(0, 4));
              }).finally(() => {
                setIsAiLoading(false);
              });
            } else {
                setIsAiLoading(false);
            }
    
        } catch (error) {
            console.error("Không thể tìm nạp dữ liệu khóa học:", error);
            toast({
                variant: 'destructive',
                title: t('dashboard_load_error_title'),
                description: t('dashboard_load_error_desc'),
            });
            setIsAiLoading(false);
        } finally {
            setLoading(false);
        }
    }
    
    if (!authLoading) {
      fetchAllData();
    }
  }, [authLoading, user, profile, enrolledCourses, language, t, toast, findMatchingPath, learningPathDeclined]);


  const handleDeclineLearningPath = () => {
    localStorage.setItem('learningPathDeclined', 'true');
    setLearningPathDeclined(true);
    toast({
        description: t('lp_decline_toast')
    });
  };

  const handleAcceptLearningPath = async () => {
    if (!user || !suggestedLearningPath) return;
    const coursesToEnroll = learningPathCourses;
    setEnrolling('learning-path');

    try {
        await Promise.all(coursesToEnroll.map(course => enrollInCourse(user.uid, course.id)));
        
        toast({
            title: t('lp_accept_success_title'),
            description: t('lp_accept_success_desc', {count: coursesToEnroll.length}),
        });
        localStorage.setItem('learningPathDeclined', 'true');
        setLearningPathDeclined(true);

        await fetchEnrolledCourses(); // Refresh context
        
    } catch(error) {
        toast({
            variant: 'destructive',
            title: t('enroll_failed'),
            description: t('lp_enroll_failed_desc')
        });
    } finally {
        setEnrolling(null);
    }
  };
  
  const handleEnroll = async (courseId: string, nextAction?: any) => {
    if (!user) {
        toast({ variant: "destructive", title: t('not_logged_in_error'), description: t('must_log_in_to_enroll') });
        router.push('/login');
        return;
    }

    setEnrolling(courseId);

    try {
        if (nextAction) {
             const { type, config, triggerType } = nextAction;
            let path = '#';
            if (type === 'quiz' && config?.quizId) {
                path = `/quiz/${config.quizId}?courseId=${courseId}&triggerType=${triggerType}`;
            } else if (type === 'book-appointment' && config?.appointmentSettingId) {
                path = `/appointment/book?courseId=${courseId}&triggerType=${triggerType}&appointmentSettingId=${config.appointmentSettingId}`;
            } else if (type === 'popup-display' && config?.popupId) {
                const popupData = await getPopupById(config.popupId);
                setActivePopup(popupData || null);
                setPopupCourseContext(courseId);
                setIsPopupOpen(true);
                setEnrolling(null); // Stop loading as popup is shown
                return;
            }
            router.push(path);
            return;
        }

        const result = await checkAndEnrollUserAfterSubmission(user.uid, courseId);
        
        if (result.status === 'enrolled') {
            await fetchEnrolledCourses();
            toast({ title: t('enrolled_success'), description: t('enrolled_success_desc') });
            router.push(`/courses/${courseId}`);
        } else if (result.status === 'pending' && result.nextAction) {
            const { type, config, triggerType } = result.nextAction;
            
            if (type === 'popup-display' && config?.popupId) {
                const popupData = await getPopupById(config.popupId);
                setActivePopup(popupData || null);
                setPopupCourseContext(courseId); // Set context for the popup
                setIsPopupOpen(true);
            } else if (type === 'quiz' && config?.quizId) {
                router.push(`/quiz/${config.quizId}?courseId=${courseId}&triggerType=${triggerType}`);
            } else if (type === 'book-appointment') {
                router.push(`/appointment/book?courseId=${courseId}&triggerType=${triggerType}&appointmentSettingId=${config.appointmentSettingId}`);
            } else {
                 throw new Error("Next action is defined but has no valid navigation target.");
            }
        } else {
             // This case might happen if all actions are done but enrollment somehow failed.
            await enrollInCourse(user.uid, courseId);
            await fetchEnrolledCourses();
            router.push(`/courses/${courseId}`);
        }

    } catch (error: any) {
        console.error("Enrollment process failed:", error);
        toast({ variant: "destructive", title: t('enroll_failed'), description: error.message || t('enroll_failed_desc') });
    } finally {
        if (!activePopup) { // Don't stop enrolling if a popup is about to open
            setEnrolling(null);
        }
    }
  }

  const handleConfirmPopup = async () => {
    if (!user || !popupCourseContext) return;
    setIsPopupOpen(false);
    setActivePopup(null);
    // After confirming, re-trigger the enroll/next-action check for the correct course
    await handleEnroll(popupCourseContext);
    setPopupCourseContext(null);
  };

  const recentCourses = useMemo(() => {
    return [...enrolledCourses]
        .sort((a,b) => (b.lastViewedAt?.getTime() || 0) - (a.lastViewedAt?.getTime() || 0));
  }, [enrolledCourses]);

  const DashboardSkeleton = () => (
    <div className="space-y-8">
        <Skeleton className="h-40 w-full" />
        <div className="space-y-4">
            <Skeleton className="h-8 w-1/3" />
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <Card key={i} className="h-full flex flex-col">
                        <CardContent className="p-0 flex flex-col flex-grow">
                            <Skeleton className="aspect-video w-full" />
                            <div className="p-4 flex-grow space-y-2">
                                <Skeleton className="h-5 w-3/4" />
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-5/6" />
                            </div>
                        </CardContent>
                        <div className="p-4 pt-0">
                            <Skeleton className="h-9 w-full" />
                        </div>
                    </Card>
                ))}
            </div>
        </div>
    </div>
  );

  if (authLoading || loading) {
      return <DashboardSkeleton />;
  }

  return (
    <>
    <div className="space-y-8">
        <div className="relative overflow-hidden rounded-xl p-6 md:p-8 bg-[#9BA0FC]">
            {/* Decorative shapes */}
            <div className="absolute top-0 left-0 w-32 h-32 bg-[#FF87CF] rounded-full opacity-50 -translate-x-1/2 -translate-y-1/2 blur-2xl"></div>
            <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#9CA0FB] rounded-full opacity-50 translate-x-1/2 translate-y-1/2 blur-2xl"></div>

            <div className="relative z-10 text-white">
                <h1 className="text-[20px] font-semibold leading-[140%] capitalize">{t('welcome_user', {name: user?.displayName || user?.email || 'User'})}</h1>
                <p className="mt-2 max-w-2xl text-white/80">
                    {t('dashboard_welcome_message')}
                </p>
                <div className="mt-6">
                    <Button asChild variant="secondary" className="bg-white text-black hover:bg-white/90">
                        <Link href="/courses">
                            {t('explore_courses')} <ArrowRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </div>
            </div>
        </div>


        {suggestedLearningPath && learningPathCourses.length > 0 && !learningPathDeclined && (
            <Card className="bg-accent/10 border-accent/50">
                <CardHeader>
                    <div className="flex items-center gap-2">
                        <Sparkles className="text-accent" />
                        <CardTitle className="text-accent">{suggestedLearningPath.title}</CardTitle>
                    </div>
                    <CardDescription
                        className="prose prose-sm dark:prose-invert max-w-none"
                        dangerouslySetInnerHTML={{ __html: suggestedLearningPath.description }}
                    />
                </CardHeader>
                <CardContent className="space-y-2">
                    {learningPathCourses.map(course => (
                        <div key={course.id} className="flex items-center gap-3 p-2 rounded-md bg-background/50">
                            <BookCheck className="h-5 w-5 text-primary" />
                            <span className="font-medium">{typeof course.title === 'object' ? course.title[language] : course.title}</span>
                        </div>
                    ))}
                </CardContent>
                <CardFooter className="gap-4">
                    <Button onClick={handleAcceptLearningPath} disabled={enrolling === 'learning-path'}>
                        {enrolling === 'learning-path' ? t('enrolling') : t('start_learning_path')}
                    </Button>
                    <Button variant="ghost" onClick={handleDeclineLearningPath}>{t('maybe_later')}</Button>
                </CardFooter>
            </Card>
        )}

       {recentCourses.length > 0 && (
        <div className="space-y-4">
            <h2 className="text-xl font-semibold">{t('lets_start_learning')}</h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {recentCourses.map(course => (
                    <EnrolledCourseCard key={course.id} course={course} />
                ))}
            </div>
        </div>
       )}

       {isAiLoading ? (
            <div className="space-y-4">
                <h2 className="text-xl font-semibold">{t('skills_for_you')}</h2>
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Card key={i} className="h-full flex flex-col">
                            <CardContent className="p-0 flex flex-col flex-grow">
                                <Skeleton className="aspect-video w-full" />
                                <div className="p-4 flex-grow space-y-2">
                                    <Skeleton className="h-5 w-3/4" />
                                    <Skeleton className="h-4 w-full" />
                                    <Skeleton className="h-4 w-5/6" />
                                </div>
                            </CardContent>
                            <div className="p-4 pt-0">
                                <Skeleton className="h-9 w-full" />
                            </div>
                        </Card>
                    ))}
                </div>
            </div>
        ) : aiRecommendedCourses.length > 0 && (
            <div className="space-y-4">
                <h2 className="text-xl font-semibold">{t('skills_for_you')}</h2>
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {aiRecommendedCourses.map(course => (
                        <DiscoveryCourseCard 
                            key={course.id} 
                            course={course} 
                            onEnroll={handleEnroll} 
                            isEnrolling={enrolling === course.id} 
                        />
                    ))}
                </div>
            </div>
       )}
        
       {recommendedCourses.length > 0 && (
            <div className="space-y-4">
                <h2 className="text-xl font-semibold">{t('what_to_learn_next')}</h2>
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {recommendedCourses.map(course => (
                        <DiscoveryCourseCard 
                            key={course.id} 
                            course={course} 
                            onEnroll={handleEnroll} 
                            isEnrolling={enrolling === course.id} 
                        />
                    ))}
                </div>
            </div>
       )}
    </div>
    <PopupDisplayDialog 
        open={isPopupOpen}
        onOpenChange={setIsPopupOpen}
        popup={activePopup}
        onConfirm={handleConfirmPopup}
        courseId={popupCourseContext}
    />
    </>
  );
}
