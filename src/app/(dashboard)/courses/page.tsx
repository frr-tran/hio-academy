'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Course } from '@/models/course';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/hooks/use-translation';
import { CourseGrid } from '@/components/user/course-grid';
import { CourseFlow, getAllCourseFlows } from '@/firebase/course-flows';
import { getAllCourses as fbGetAllCourses, getCourseRatingDetails } from '@/firebase/courses';
import { CourseWithRequirements } from '@/models/course';

export default function CoursesPage() {
  const [allCourses, setAllCourses] = useState<CourseWithRequirements[]>([]);
  const { loading: authLoading, enrolledCourseIds } = useAuth();
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  const { t, language } = useTranslation();
  const { toast } = useToast();
  
  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const [fetchedCourses, fetchedFlows] = await Promise.all([
        fbGetAllCourses(),
        getAllCourseFlows()
      ]);

      const flowsById = new Map<string, CourseFlow>(fetchedFlows.map(f => [f.id, f]));

      const coursesWithDetails = await Promise.all(
        fetchedCourses.map(async (course) => {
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

  const discoveryCourses = useMemo(() => {
    return filteredCourses.filter(c => !enrolledCourseIds.has(c.id));
  }, [filteredCourses, enrolledCourseIds]);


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
                 <CourseGrid 
                    courses={discoveryCourses}
                    isLoading={loading || authLoading}
                    type="discovery"
                 />
            </TabsContent>
            <TabsContent value="my-courses" className="mt-6">
                <CourseGrid 
                    isLoading={loading || authLoading}
                    type="enrolled"
                />
            </TabsContent>
        </Tabs>
    </div>
  );
}
