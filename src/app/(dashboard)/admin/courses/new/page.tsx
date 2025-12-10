'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import dynamic from 'next/dynamic';
import { useTranslation } from '@/hooks/use-translation';
import { Skeleton } from '@/components/ui/skeleton';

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


export default function NewCoursePage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('ci_create_new_course')}</CardTitle>
        <CardDescription>
          {t('ci_fill_details_to_create')}
        </CardDescription>
      </CardHeader>
      <CardContent>
          <CourseForm />
      </CardContent>
    </Card>
  );
}
