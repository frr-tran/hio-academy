
'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CourseForm } from '@/components/admin/course-form';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useTranslation } from '@/hooks/use-translation';

export default function EditCoursePage() {
  const params = useParams();
  const router = useRouter();
  const { user, role, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  
  const courseId = params.id as string;
  const isNew = courseId === 'new';

  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [loading, setLoading] = useState(!isNew);

  useEffect(() => {
    if (isNew || !courseId) {
      setLoading(false);
      return;
    }

    async function fetchCourse() {
      if (!user) return;
      setLoading(true);
      try {
        const fetchedCourse = await getCourseById(courseId);
        if (fetchedCourse) {
            // Security check: ensure teacher can only edit their own course
            if (role === 'teacher' && fetchedCourse.createdBy !== user.uid) {
                 toast({ variant: 'destructive', title: t('error'), description: "You don't have permission to edit this course." });
                 router.replace('/admin/courses');
                 return;
            }
          setCourse(fetchedCourse);
        } else {
          toast({ variant: 'destructive', title: t('error'), description: t('course_not_found') });
          router.replace('/admin/courses');
        }
      } catch (error) {
        console.error("Failed to fetch course:", error);
        toast({ variant: 'destructive', title: t('error'), description: "Failed to load course data." });
      } finally {
        setLoading(false);
      }
    }

    if (!authLoading) {
        fetchCourse();
    }
  }, [courseId, isNew, user, role, authLoading, router, toast, t]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isNew ? t('ci_create_new_course') : t('edit_course')}</CardTitle>
        <CardDescription>
          {isNew ? t('ci_fill_details_to_create') : t('update_this_course_details')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-10 w-1/3" />
          </div>
        ) : (
          <CourseForm course={course} />
        )}
      </CardContent>
    </Card>
  );
}
