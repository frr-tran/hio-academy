'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { getCourseById, Course } from '@/lib/firebase/courses';
import { CourseForm } from '@/components/admin/course-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

export default function CourseDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const isNewCourse = id === 'new';

  useEffect(() => {
    if (!isNewCourse) {
      async function fetchCourse() {
        try {
          const fetchedCourse = await getCourseById(id);
          setCourse(fetchedCourse);
        } catch (error) {
          console.error('Failed to fetch course:', error);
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
        <CardTitle>{isNewCourse ? 'Create New Course' : 'Edit Course'}</CardTitle>
        <CardDescription>
          {isNewCourse ? 'Fill out the details to create a new course.' : 'Update the details for this course.'}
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
