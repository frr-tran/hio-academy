'use client';
import { useAuth } from '@/hooks/use-auth';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { getEnrolledCoursesWithProgress, CourseWithProgress, getAllCourses, getCourseRatingDetails, enrollInCourse } from '@/firebase/courses';
import { getPublicLearningPaths, LearningPath } from '@/firebase/learning-paths';
import { Skeleton } from '../ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { Button } from '../ui/button';
import Link from 'next/link';
import { ArrowRight, Star, Sparkles, BookCheck } from 'lucide-react';
import { Course } from '@/firebase/courses';
import { EnrolledCourseCard, DiscoveryCourseCard } from './course-carousel';
import { useRouter } from 'next/navigation';
import { ShapeDeco } from '../shape-deco';
import { recommendCourses } from '@/ai/flows/recommend-courses-flow';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../ui/card';
import type { UserProfile } from '@/firebase/auth';
import { useTranslation } from '@/hooks/use-translation';

type CourseWithRating = Course & { averageRating: number; ratingCount: number };

const ageRanges = ["under-25", "25-35", "over-35"];
const experiences = ["under-1", "1-2", "3", "over-3"];
const professions = ["nursing", "companion", "nanny", "doctor", "other"];

export function UserDashboard() {
  const { user, profile, loading: authLoading, enrolledCourses, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const [allLearningPaths, setAllLearningPaths] = useState<LearningPath[]>([]);
  const [recommendedCourses, setRecommendedCourses] = useState<CourseWithRating[]>([]);
  const [aiRecommendedCourses, setAiRecommendedCourses] = useState<CourseWithRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAiLoading, setIsAiLoading] = useState(true);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [suggestedLearningPath, setSuggestedLearningPath] = useState<LearningPath | null>(null);
  const [learningPathCourses, setLearningPathCourses] = useState<Course[]>([]);
  const [learningPathDeclined, setLearningPathDeclined] = useState(false);


  const router = useRouter();

  useEffect(() => {
    // Check localStorage once on component mount
    setLearningPathDeclined(localStorage.getItem('learningPathDeclined') === 'true');
  }, []);

  const findMatchingPath = useCallback((paths: LearningPath[], profileData: UserProfile | null): LearningPath | null => {
    if (!profileData) return null;

    for (const path of paths) {
        const { targetCriteria } = path;
        let totalCriteria = 0;
        let matchedCriteria = 0;

        // Check age range
        if (targetCriteria.ageRanges && targetCriteria.ageRanges.length > 0) {
            totalCriteria++;
            if (profileData.ageRange && targetCriteria.ageRanges.includes(profileData.ageRange)) {
                matchedCriteria++;
            }
        }

        // Check experience
        if (targetCriteria.experiences && targetCriteria.experiences.length > 0) {
            totalCriteria++;
            if (profileData.experience && targetCriteria.experiences.includes(profileData.experience)) {
                matchedCriteria++;
            }
        }

        // Check profession
        if (targetCriteria.professions && targetCriteria.professions.length > 0) {
            totalCriteria++;
            if (profileData.profession && targetCriteria.professions.includes(profileData.profession)) {
                matchedCriteria++;
            }
        }

        // If there are criteria defined and at least one matches, it's a valid path.
        if (totalCriteria > 0 && matchedCriteria > 0) {
            return path;
        }
    }

    return null; // No path matched.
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
            const [allCoursesData, allPaths] = await Promise.all([
                getAllCourses(),
                getPublicLearningPaths(),
            ]);
            
            const coursesWithRatings = await Promise.all(
              allCoursesData.map(async (course) => {
                  const ratingDetails = await getCourseRatingDetails(course.id);
                  return { ...course, ...ratingDetails };
              })
            );
    
            setAllLearningPaths(allPaths);
    
            const enrolledIds = new Set(enrolledCourses.map(c => c.id));
            const availableForRecommendation = coursesWithRatings.filter(c => !enrolledIds.has(c.id));
            setRecommendedCourses(availableForRecommendation);
            
            // --- Learning Path Logic ---
            if (!learningPathDeclined && enrolledCourses.length === 0 && profile.onboardingCompleted) {
                const matchedPath = findMatchingPath(allPaths, profile);
                if (matchedPath) {
                    const pathCourses = coursesWithRatings.filter(c => matchedPath.courseIds.includes(c.id));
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
  }, [authLoading, user, profile, toast, findMatchingPath, t, language, enrolledCourses, learningPathDeclined]);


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
  
  const handleEnroll = async (courseId: string) => {
    if (!user) {
        toast({ variant: "destructive", title: t('not_logged_in_error'), description: t('must_log_in_to_enroll') });
        return;
    }
    setEnrolling(courseId);
    try {
        await enrollInCourse(user.uid, courseId);
        await fetchEnrolledCourses(); // Refresh context
        router.push(`/courses/${courseId}`);
    } catch (error) {
        console.error("Đăng ký không thành công:", error);
        toast({ variant: "destructive", title: t('enroll_failed'), description: t('enroll_failed_desc') });
    } finally {
        setEnrolling(null);
    }
}
  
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
    <div className="space-y-8">
        <div className="relative w-full p-8 overflow-hidden flex items-center rounded-[10px] bg-[#9BA0FC] shadow-[0_4px_10px_0_rgba(37,73,150,0.10)]">
            <div
              className="absolute"
              style={{
                width: '119px',
                height: '116px',
                top: '-49px',
                left: '-47px',
                borderRadius: '50%',
                background: '#FFF',
                opacity: 0.7,
                filter: 'blur(25px)',
              }}
            />
             <div
              className="absolute"
              style={{
                width: '125px',
                height: '114px',
                top: '-66px',
                left: '17px',
                borderRadius: '50%',
                background: '#FF87CF',
                filter: 'blur(25px)',
              }}
            />
            <div className="flex-1 space-y-4 z-10">
                <h1 className="text-xl font-semibold capitalize leading-snug text-white">{t('welcome_user', {name: user?.displayName || user?.email || 'User'})}</h1>
                <p className="text-white/80 max-w-2xl">
                    {t('dashboard_welcome_message')}
                </p>
                 <Button asChild className="bg-white text-black hover:bg-gray-200">
                    <Link href="/courses">
                        {t('explore_courses')} <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                </Button>
            </div>
        </div>

        {suggestedLearningPath && learningPathCourses.length > 0 && !learningPathDeclined && (
            <Card className="bg-accent/10 border-accent/50">
                <CardHeader>
                    <div className="flex items-center gap-2">
                        <Sparkles className="text-accent" />
                        <CardTitle className="text-accent">{suggestedLearningPath.title}</CardTitle>
                    </div>
                    <CardDescription>{suggestedLearningPath.description}</CardDescription>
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
  );
}
