'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { getLearningPathById, LearningPath } from '@/firebase/learning-paths';
import { getAllCourses, Course } from '@/firebase/courses';
import { LearningPathForm } from '@/components/admin/learning-path-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/hooks/use-translation';

export default function LearningPathDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [learningPath, setLearningPath] = useState<LearningPath | undefined>(undefined);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const isNew = id === 'new';
  const { t } = useTranslation();

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const courses = await getAllCourses();
        setAllCourses(courses);

        if (!isNew) {
          const fetchedPath = await getLearningPathById(id);
          setLearningPath(fetchedPath);
        }
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [id, isNew]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isNew ? t('lp_form_create_title') : t('lp_form_edit_title')}</CardTitle>
        <CardDescription>
          {isNew ? t('lp_form_create_desc') : t('lp_form_edit_desc')}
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
          <LearningPathForm learningPath={learningPath} allCourses={allCourses} />
        )}
      </CardContent>
    </Card>
  );
}
