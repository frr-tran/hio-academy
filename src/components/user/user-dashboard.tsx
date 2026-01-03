
'use client';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '../ui/button';
import Link from 'next/link';
import { ArrowRight, BookCheck, Sparkles } from 'lucide-react';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/hooks/use-translation';
import { CourseGrid } from './course-grid';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../ui/card';
import { CourseWithRequirements } from '@/models/course';
import { LearningPath, getPublicLearningPaths } from '@/firebase/learning-paths';
import { CourseFlow, getAllCourseFlows } from '@/firebase/course-flows';
import { getAllCourses, getCourseRatingDetails, enrollInCourse } from '@/firebase/courses';
import type { UserProfile } from '@/firebase/auth';
import { recommendCourses } from '@/ai/flows/recommend-courses-flow';
import { updateUserActiveLearningPath } from '@/firebase/auth';


export function UserDashboard() {
  const { user, profile, loading: authLoading, enrolledCourses, fetchEnrolledCourses } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const router = useRouter();
  const [allCourses, setAllCourses] = useState<CourseWithRequirements[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAiLoading, setIsAiLoading] = useState(true);
  const [suggestedLearningPath, setSuggestedLearningPath] = useState<LearningPath | null>(null);
  const [learningPathCourses, setLearningPathCourses] = useState<CourseWithRequirements[]>([]);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [aiRecommendedCourses, setAiRecommendedCourses] = useState<CourseWithRequirements[]>([]);


  const findMatchingPath = useCallback((paths: LearningPath[], profileData: UserProfile | null): LearningPath | null => {
    if (!profileData) return null;
    for (const path of paths) {
      const { targetCriteria } = path;
      let hasCriteria = false;
      let isMatched = false;
      if (targetCriteria.ageRanges && targetCriteria.ageRanges.length > 0) {
        hasCriteria = true;
        if (profileData.ageRange && targetCriteria.ageRanges.includes(profileData.ageRange)) isMatched = true;
      }
      if (!isMatched && targetCriteria.experiences && targetCriteria.experiences.length > 0) {
        hasCriteria = true;
        if (profileData.experience && targetCriteria.experiences.includes(profileData.experience)) isMatched = true;
      }
      if (!isMatched && targetCriteria.professions && targetCriteria.professions.length > 0) {
        hasCriteria = true;
        if (profileData.profession && targetCriteria.professions.includes(profileData.profession)) isMatched = true;
      }
      if (hasCriteria && isMatched) return path;
    }
    return null;
  }, []);
  
  useEffect(() => {
    async function fetchAllData() {
        if (!user || !profile) { 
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
            
            const coursesWithDetails = await Promise.all(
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
            setAllCourses(coursesWithDetails);
    
            if (enrolledCourses.length === 0 && profile.onboardingCompleted) {
                const activePathInfo = profile.activeLearningPath;
                let matchedPath: LearningPath | null = null;

                if (activePathInfo && activePathInfo.pathId) {
                    // A path has already been suggested, use it regardless of status (we filter display later)
                    matchedPath = allPaths.find(p => p.id === activePathInfo.pathId) || null;
                } else {
                    // No path suggested yet, find a new one.
                    matchedPath = findMatchingPath(allPaths, profile);
                    if (matchedPath) {
                        // Store the new suggestion in Firestore.
                        await updateUserActiveLearningPath(user.uid, { pathId: matchedPath.id, status: 'suggested' });
                    }
                }
                
                if (matchedPath) {
                    const pathCourses = coursesWithDetails.filter(c => matchedPath.courseIds.includes(c.id));
                    if (pathCourses.length > 0) {
                        setSuggestedLearningPath(matchedPath);
                        setLearningPathCourses(pathCourses);
                    }
                }
            }

            const enrolledIds = new Set(enrolledCourses.map(c => c.id));
            const availableForRecommendation = coursesWithDetails.filter(c => !enrolledIds.has(c.id));

            if (availableForRecommendation.length > 0) {
                const enrolledForAI = enrolledCourses.map(c => ({ id: c.id, title: getTranslation(c.title, language), description: getTranslation(c.description, language), level: c.level }));
                const allForAI = availableForRecommendation.map(c => ({ id: c.id, title: getTranslation(c.title, language), description: getTranslation(c.description, language), level: c.level }));
              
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
              }).finally(() => {
                setIsAiLoading(false);
              });
            } else {
                setIsAiLoading(false);
            }
        } catch (error) {
            console.error("Không thể tìm nạp dữ liệu khóa học:", error);
            toast({ variant: 'destructive', title: t('dashboard_load_error_title'), description: t('dashboard_load_error_desc') });
            setIsAiLoading(false);
        } finally {
            setLoading(false);
        }
    }
    
    if (!authLoading) fetchAllData();
  }, [authLoading, user, profile, enrolledCourses, language, t, toast, findMatchingPath]);

  const handleDeclineLearningPath = async () => {
      if (!user || !suggestedLearningPath) return;
      try {
        await updateUserActiveLearningPath(user.uid, { pathId: suggestedLearningPath.id, status: 'declined' });
        setSuggestedLearningPath(null); // Hide it from the UI immediately
        toast({ description: t('lp_decline_toast') });
      } catch (error) {
        console.error("Failed to decline learning path:", error);
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể cập nhật lựa chọn của bạn.' });
      }
  };

  const handleAcceptLearningPath = async () => {
    if (!learningPathCourses || learningPathCourses.length === 0) return;
    const firstCourseId = learningPathCourses[0].id;
    router.push(`/courses/${firstCourseId}`);
    
    if(user && suggestedLearningPath) {
        // Optimistically hide, then update Firestore
        setSuggestedLearningPath(null); 
        await updateUserActiveLearningPath(user.uid, { pathId: suggestedLearningPath.id, status: 'accepted' });
    }
  };
  
  const recentCourses = useMemo(() => {
    return [...enrolledCourses].sort((a, b) => (b.lastViewedAt?.getTime() || 0) - (a.lastViewedAt?.getTime() || 0));
  }, [enrolledCourses]);

  const getTranslation = (field: string | { vi: string, en: string }, language: 'vi' | 'en') => {
    if (typeof field === 'string') return field;
    return field[language] || field.vi;
  };

  const shouldShowLearningPath = suggestedLearningPath && 
                                 learningPathCourses.length > 0 &&
                                 profile?.activeLearningPath?.status === 'suggested';
  
  const debugInfo = {
    loading,
    isAiLoading,
    authLoading,
    onboardingCompleted: profile?.onboardingCompleted,
    enrolledCourseCount: enrolledCourses.length,
    activeLearningPath: profile?.activeLearningPath,
    foundMatchingPath: !!suggestedLearningPath,
    pathCourseCount: learningPathCourses.length,
    shouldShowUI: shouldShowLearningPath,
  };
  
  return (
    <div className="space-y-8">
        <div className="relative overflow-hidden rounded-xl p-6 md:p-8 bg-[#9BA0FC]">
            <div className="absolute top-0 left-0 w-32 h-32 bg-[#FF87CF] rounded-full opacity-50 -translate-x-1/2 -translate-y-1/2 blur-2xl"></div>
            <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#9CA0FB] rounded-full opacity-50 translate-x-1/2 translate-y-1/2 blur-2xl"></div>
            <div className="relative z-10 text-white">
                <h1 className="text-[20px] font-semibold leading-[140%] capitalize">{t('welcome_user', {name: user?.displayName || user?.email || 'User'})}</h1>
                <p className="mt-2 max-w-2xl text-white/80">{t('dashboard_welcome_message')}</p>
                <div className="mt-6">
                    <Button asChild variant="secondary" className="bg-white text-black hover:bg-white/90">
                        <Link href="/courses">{t('explore_courses')} <ArrowRight className="ml-2 h-4 w-4" /></Link>
                    </Button>
                </div>
            </div>
        </div>

        <Card className="bg-yellow-50 border-yellow-200">
            <CardHeader>
                <CardTitle>Debug Console</CardTitle>
                <CardDescription>Real-time state for diagnosing the learning path UI.</CardDescription>
            </CardHeader>
            <CardContent>
                <pre className="text-xs bg-white p-4 rounded-md overflow-x-auto">
                    {JSON.stringify(debugInfo, (key, value) => {
                        if (value instanceof Map) {
                            return Array.from(value.entries());
                        }
                        if (key === 'activeLearningPath' && value) {
                            return {
                                ...value,
                                suggestedAt: value.suggestedAt?.toDate ? value.suggestedAt.toDate().toISOString() : value.suggestedAt
                            };
                        }
                        return value;
                    }, 2)}
                </pre>
            </CardContent>
        </Card>

        {shouldShowLearningPath && (
            <Card className="bg-accent/10 border-accent/50">
                <CardHeader>
                    <div className="flex items-center gap-2"><Sparkles className="text-accent" /><CardTitle className="text-accent">{suggestedLearningPath.title}</CardTitle></div>
                    <CardDescription className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: suggestedLearningPath.description }} />
                </CardHeader>
                <CardContent className="space-y-2">
                    {learningPathCourses.map(course => (
                        <div key={course.id} className="flex items-center gap-3 p-2 rounded-md bg-background/50">
                            <BookCheck className="h-5 w-5 text-primary" />
                            <span className="font-medium">{getTranslation(course.title, language)}</span>
                        </div>
                    ))}
                </CardContent>
                <CardFooter className="gap-4">
                    <Button onClick={handleAcceptLearningPath} disabled={enrolling === 'learning-path'}>{enrolling === 'learning-path' ? t('enrolling') : t('start_learning_path')}</Button>
                    <Button variant="ghost" onClick={handleDeclineLearningPath}>{t('maybe_later')}</Button>
                </CardFooter>
            </Card>
        )}

       {recentCourses.length > 0 && (
          <div className="space-y-4">
              <h2 className="text-xl font-semibold">{t('lets_start_learning')}</h2>
              <CourseGrid courses={recentCourses} isLoading={loading || authLoading} type="enrolled" />
          </div>
       )}

       <div className="space-y-4">
          <h2 className="text-xl font-semibold">{t('what_to_learn_next')}</h2>
          <CourseGrid
              courses={aiRecommendedCourses.length > 0 ? aiRecommendedCourses : allCourses.filter(c => !enrolledCourses.some(ec => ec.id === c.id))}
              isLoading={loading || authLoading || isAiLoading}
              type="discovery"
           />
        </div>
    </div>
  );
}
