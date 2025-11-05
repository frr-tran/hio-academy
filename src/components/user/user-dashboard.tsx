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
  const { user, profile, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const [enrolledCourses, setEnrolledCourses] = useState<CourseWithProgress[]>([]);
  const [allLearningPaths, setAllLearningPaths] = useState<LearningPath[]>([]);
  const [recommendedCourses, setRecommendedCourses] = useState<CourseWithRating[]>([]);
  const [aiRecommendedCourses, setAiRecommendedCourses] = useState<CourseWithRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAiLoading, setIsAiLoading] = useState(true);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [suggestedLearningPath, setSuggestedLearningPath] = useState<LearningPath | null>(null);
  const [learningPathCourses, setLearningPathCourses] = useState<Course[]>([]);
  const [showLearningPath, setShowLearningPath] = useState(false);

  const router = useRouter();

  const findMatchingPath = useCallback((paths: LearningPath[], profileData: UserProfile | null): LearningPath | null => {
    if (!profileData) return null;

    for (const path of paths) {
      const { targetCriteria } = path;
      let isMatch = true;

      const criteriaChecks = [
        { userValue: profileData.ageRange, pathValues: targetCriteria.ageRanges },
        { userValue: profileData.experience, pathValues: targetCriteria.experiences },
        { userValue: profileData.profession, pathValues: targetCriteria.professions },
      ];

      for (const check of criteriaChecks) {
        // If the path defines specific criteria for this group (i.e., it's not empty)...
        if (check.pathValues && check.pathValues.length > 0) {
          // ...then the user's profile value MUST be in that list of criteria.
          if (!check.userValue || !check.pathValues.includes(check.userValue)) {
            isMatch = false; // User doesn't meet this specific requirement.
            break; // No need to check other criteria for this path, it's a fail.
          }
        }
        // If pathValues is empty or undefined, it means this criterion group is not restrictive, so we don't check it.
      }

      if (isMatch) {
        return path; // Return the first path that matches all its defined criteria.
      }
    }

    return null; // No path matched.
  }, []);

  useEffect(() => {
    async function fetchAllData() {
        if (!user) {
          if (!authLoading) setLoading(false);
          return;
        };

        setLoading(true);
        setIsAiLoading(true);
        try {
            const [enrolledData, allCoursesData, allPaths] = await Promise.all([
                getEnrolledCoursesWithProgress(user.uid),
                getAllCourses(),
                getPublicLearningPaths(),
            ]);
            
            const coursesWithRatings = await Promise.all(
              allCoursesData.map(async (course) => {
                  const ratingDetails = await getCourseRatingDetails(course.id);
                  return { ...course, ...ratingDetails };
              })
            );
    
            const enrolledDataWithRatings = enrolledData.map(enrolledCourse => {
                const ratingInfo = coursesWithRatings.find(c => c.id === enrolledCourse.id);
                return { ...enrolledCourse, averageRating: ratingInfo?.averageRating ?? 0, ratingCount: ratingInfo?.ratingCount ?? 0 };
            });
    
            setEnrolledCourses(enrolledDataWithRatings);
            setAllLearningPaths(allPaths);
    
            const enrolledIds = new Set(enrolledData.map(c => c.id));
            const availableForRecommendation = coursesWithRatings.filter(c => !enrolledIds.has(c.id));
            setRecommendedCourses(availableForRecommendation);
            
            // --- Learning Path Logic ---
             const learningPathDeclined = localStorage.getItem('learningPathDeclined');
            if (!learningPathDeclined && enrolledData.length === 0 && profile) {
                const matchedPath = findMatchingPath(allPaths, profile);
                if (matchedPath) {
                    const pathCourses = coursesWithRatings.filter(c => matchedPath.courseIds.includes(c.id));
                    if (pathCourses.length > 0) {
                        setSuggestedLearningPath(matchedPath);
                        setLearningPathCourses(pathCourses);
                        setShowLearningPath(true);
                    }
                }
            }

            // AI recommendations are now fetched asynchronously after initial render
            if (availableForRecommendation.length > 0) {
                const enrolledForAI = enrolledData.map(c => ({ 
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
    
    if (!authLoading && profile) { // Wait for profile to be loaded
      fetchAllData();
    } else if (!authLoading) { // If not loading but no profile, we can still proceed
        setLoading(false);
    }
  }, [authLoading, user, toast, findMatchingPath, profile, t, language]);


  const handleDeclineLearningPath = () => {
    localStorage.setItem('learningPathDeclined', 'true');
    setShowLearningPath(false);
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
        setShowLearningPath(false);

        // Re-fetch data after enrollment
        const enrolledData = await getEnrolledCoursesWithProgress(user.uid);
        setEnrolledCourses(enrolledData);
        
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
        
        // Re-fetch enrollments to update the UI
        const enrolledData = await getEnrolledCoursesWithProgress(user.uid);
        setEnrolledCourses(enrolledData);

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

        {showLearningPath && suggestedLearningPath && learningPathCourses.length > 0 && (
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
                            <span className="font-medium">{course.title}</span>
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
