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

type CourseWithRating = Course & { averageRating: number; ratingCount: number };

const ageRanges = ["under-25", "25-35", "over-35"];
const experiences = ["under-1", "1-2", "3", "over-3"];
const professions = ["nursing", "companion", "nanny", "doctor", "other"];

export function UserDashboard() {
  const { user, profile, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [enrolledCourses, setEnrolledCourses] = useState<CourseWithProgress[]>([]);
  const [recommendedCourses, setRecommendedCourses] = useState<CourseWithRating[]>([]);
  const [aiRecommendedCourses, setAiRecommendedCourses] = useState<CourseWithRating[]>([]);
  const [allLearningPaths, setAllLearningPaths] = useState<LearningPath[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState<string | null>(null);
  const [suggestedLearningPath, setSuggestedLearningPath] = useState<LearningPath | null>(null);
  const [learningPathCourses, setLearningPathCourses] = useState<Course[]>([]);
  const [showLearningPath, setShowLearningPath] = useState(false);

  const router = useRouter();

  const fetchCourseData = useCallback(async () => {
    if (!user || !profile) return;
    setLoading(true);

    try {
        const [enrolledData, allCoursesData, allPaths] = await Promise.all([
            getEnrolledCoursesWithProgress(user.uid),
            getAllCourses(),
            getPublicLearningPaths(),
        ]);
        
        setAllLearningPaths(allPaths);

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

        const enrolledIds = new Set(enrolledData.map(c => c.id));
        const availableForRecommendation = coursesWithRatings.filter(c => !enrolledIds.has(c.id));
        setRecommendedCourses(availableForRecommendation);

        // AI recommendations
        if (availableForRecommendation.length > 0) {
          const enrolledForAI = enrolledData.map(c => ({ id: c.id, title: c.title, description: c.description, level: c.level }));
          const allForAI = availableForRecommendation.map(c => ({ id: c.id, title: c.title, description: c.description, level: c.level }));
          
          try {
            const aiResults = await recommendCourses({
              enrolledCourses: enrolledForAI.length > 0 ? enrolledForAI : [],
              allCourses: allForAI,
              count: 4,
            });

            const aiResultIds = new Set(aiResults.map(r => r.id));
            const fullAiCourses = availableForRecommendation.filter(c => aiResultIds.has(c.id));
            setAiRecommendedCourses(fullAiCourses);

          } catch(aiError) {
              console.error("AI recommendation failed:", aiError);
              setAiRecommendedCourses(availableForRecommendation.slice(0, 4));
          }
        }
    } catch (error) {
        console.error("Không thể tìm nạp dữ liệu khóa học:", error);
        toast({
            variant: 'destructive',
            title: 'Lỗi tải bảng điều khiển',
            description: 'Đã xảy ra sự cố khi tìm nạp dữ liệu khóa học của bạn.',
        });
    } finally {
        setLoading(false);
    }
  }, [user, profile, toast]);
  
  useEffect(() => {
    if (!authLoading && user && profile) {
        fetchCourseData();
    } else if (!authLoading) {
        setLoading(false);
    }
  }, [user, profile, authLoading, fetchCourseData]);

  useEffect(() => {
    // This effect handles showing the learning path suggestion.
    if (loading || !profile || !allLearningPaths.length || !recommendedCourses.length) {
      return;
    }
    
    // Don't show if user has already declined
    const learningPathDeclined = localStorage.getItem('learningPathDeclined');
    if (learningPathDeclined) {
      return;
    }
    
    // Don't show if user has already enrolled in courses
    if (enrolledCourses.length > 0) {
        return;
    }
    
    const findMatchingPath = (paths: LearningPath[], userProfile: typeof profile): LearningPath | null => {
        if (!userProfile) return null;
    
        let bestMatch: { path: LearningPath; score: number } | null = null;
    
        for (const path of paths) {
          const criteria = path.targetCriteria;
          let score = 0;
          let specificity = 0;
    
          const checkCriteria = (userValue: string | undefined, pathValues: string[] | undefined, allPossibleValues: string[]) => {
            // This criterion is not set on the path, so it matches everyone but with low specificity.
            if (!pathValues || pathValues.length === 0 || pathValues.length === allPossibleValues.length) {
              return true; 
            }
            specificity++;
            // If the criterion is set, the user must have a value and it must be in the list.
            if (userValue && pathValues.includes(userValue)) {
              score++;
              return true;
            }
            // If the criterion is set but the user's value doesn't match, this path is not a candidate.
            return false;
          };
    
          const ageMatch = checkCriteria(userProfile.ageRange, criteria.ageRanges, ageRanges);
          const expMatch = checkCriteria(userProfile.experience, criteria.experiences, experiences);
          const profMatch = checkCriteria(userProfile.profession, criteria.professions, professions);
    
          if (ageMatch && expMatch && profMatch) {
            const currentScore = specificity * 10 + score;
            if (bestMatch === null || currentScore > bestMatch.score) {
              bestMatch = { path, score: currentScore };
            }
          }
        }
        
        return bestMatch?.path ?? null;
    };
    
    const matchedPath = findMatchingPath(allLearningPaths, profile);
    
    if (matchedPath) {
        const pathCourses = recommendedCourses.filter(c => matchedPath.courseIds.includes(c.id));
        if (pathCourses.length > 0) {
          setSuggestedLearningPath(matchedPath);
          setLearningPathCourses(pathCourses);
          setShowLearningPath(true);
        }
    }
  }, [loading, profile, allLearningPaths, recommendedCourses, enrolledCourses]);


  const handleDeclineLearningPath = () => {
    localStorage.setItem('learningPathDeclined', 'true');
    setShowLearningPath(false);
    toast({
        description: "Bạn luôn có thể tìm thấy các khóa học được đề xuất trong trang tổng quan của mình."
    });
  };

  const handleAcceptLearningPath = async () => {
    if (!user || !suggestedLearningPath) return;
    const coursesToEnroll = learningPathCourses;
    setEnrolling('learning-path');

    try {
        await Promise.all(coursesToEnroll.map(course => enrollInCourse(user.uid, course.id)));
        
        // Refresh enrolled courses list
        await fetchCourseData();

        toast({
            title: "Tuyệt vời!",
            description: `Bạn đã đăng ký ${coursesToEnroll.length} khóa học mới.`,
        });
        localStorage.setItem('learningPathDeclined', 'true'); // Also hide after accepting
        setShowLearningPath(false);
    } catch(error) {
        toast({
            variant: 'destructive',
            title: 'Đăng ký không thành công',
            description: 'Đã xảy ra lỗi khi đăng ký các khóa học được đề xuất.'
        });
    } finally {
        setEnrolling(null);
    }
  };
  
  const handleEnroll = async (courseId: string) => {
    if (!user) {
        toast({ variant: "destructive", title: "Chưa đăng nhập", description: "Bạn phải đăng nhập để đăng ký." });
        return;
    }
    setEnrolling(courseId);
    try {
        await enrollInCourse(user.uid, courseId);
        await fetchCourseData(); // Refresh data
        router.push(`/courses/${courseId}`);
    } catch (error) {
        console.error("Đăng ký không thành công:", error);
        toast({ variant: "destructive", title: "Đăng ký không thành công", description: "Không thể đăng ký vào khóa học." });
    } finally {
        setEnrolling(null);
    }
}
  
  const recentCourses = useMemo(() => {
    return [...enrolledCourses]
        .sort((a,b) => (b.lastViewedAt?.getTime() || 0) - (a.lastViewedAt?.getTime() || 0));
  }, [enrolledCourses]);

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
                <h1 className="text-xl font-semibold capitalize leading-snug text-white">Chào mừng, {user?.displayName || user?.email}!</h1>
                <p className="text-white/80 max-w-2xl">
                    Học tập là một hành trình khám phá. Hãy tiếp tục xây dựng các kỹ năng để biến ngày mai của bạn trở nên tốt đẹp hơn.
                </p>
                 <Button asChild className="bg-white text-black hover:bg-gray-200">
                    <Link href="/courses">
                        Khám phá các khóa học <ArrowRight className="ml-2 h-4 w-4" />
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
                        {enrolling === 'learning-path' ? "Đang đăng ký..." : "Bắt đầu học"}
                    </Button>
                    <Button variant="ghost" onClick={handleDeclineLearningPath}>Để sau</Button>
                </CardFooter>
            </Card>
        )}

       {loading ? (
           <div className="space-y-4">
               <h2 className="text-xl font-semibold">Hãy bắt đầu học nào</h2>
               <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    <Skeleton className="h-72 w-full" />
                    <Skeleton className="h-72 w-full" />
                    <Skeleton className="h-72 w-full" />
                    <Skeleton className="h-72 w-full" />
               </div>
           </div>
       ) : recentCourses.length > 0 ? (
        <div className="space-y-4">
            <h2 className="text-xl font-semibold">Hãy bắt đầu học nào</h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {recentCourses.map(course => (
                    <EnrolledCourseCard key={course.id} course={course} />
                ))}
            </div>
        </div>
       ) : null}

       {loading ? (
           <div className="space-y-4">
               <h2 className="text-xl font-semibold">Những kỹ năng đúng với chất của bạn</h2>
               <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    <Skeleton className="h-72 w-full" />
                    <Skeleton className="h-72 w-full" />
                    <Skeleton className="h-72 w-full" />
                    <Skeleton className="h-72 w-full" />
               </div>
           </div>
       ) : aiRecommendedCourses.length > 0 ? (
        <div className="space-y-4">
            <h2 className="text-xl font-semibold">Những kỹ năng đúng với chất của bạn</h2>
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
       ) : null}
        
       {loading ? (
            <div className="space-y-4">
                <h2 className="text-xl font-semibold">Những gì cần học tiếp theo</h2>
                <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                     <Skeleton className="h-72 w-full" />
                     <Skeleton className="h-72 w-full" />
                     <Skeleton className="h-72 w-full" />
                     <Skeleton className="h-72 w-full" />
                </div>
            </div>
       ) : recommendedCourses.length > 0 ? (
            <div className="space-y-4">
                <h2 className="text-xl font-semibold">Những gì cần học tiếp theo</h2>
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
       ) : null}
    </div>
  );
}
