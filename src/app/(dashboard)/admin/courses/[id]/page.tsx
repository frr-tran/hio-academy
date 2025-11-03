'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { getCourseById, Course } from '@/firebase/courses';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import dynamic from 'next/dynamic';
import { useTranslation } from '@/hooks/use-translation';

const CourseForm = dynamic(() => import('@/components/admin/course-form').then(mod => mod.CourseForm), {
    ssr: false,
    loading: () => (
        <div className="space-y-4">
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-10 w-1/3" />
            <Skeleton className="h-48 w-full" />
        </div>
    )
});


export default function CourseDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const isNewCourse = id === 'new';
  const { t } = useTranslation();

  useEffect(() => {
    if (!isNewCourse) {
      async function fetchCourse() {
        try {
          const fetchedCourse = await getCourseById(id);
          setCourse(fetchedCourse);
        } catch (error) {
          console.error('Không thể tìm nạp khóa học:', error);
        } finally {
          setLoading(false);
        }
      }
      fetchCourse();
    } else {
      setLoading(false);
    }
  }, [id, isNewCourse]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isNewCourse ? t('ci_create_new_course') : t('edit_course')}</CardTitle>
        <CardDescription>
          {isNewCourse ? t('ci_fill_details_to_create') : t('update_this_course_details')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
           <div className="space-y-4">
                <Skeleton className="h-10 w-1/2" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-10 w-1/3" />
                <Skeleton className="h-48 w-full" />
           </div>
        ) : (
          <CourseForm course={course} />
        )}
      </CardContent>
    </Card>
  );
}
