'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { getLearningPathById, LearningPath } from '@/firebase/learning-paths';
import { getAllCourses, Course } from '@/firebase/courses';
import { LearningPathForm } from '@/components/admin/learning-path-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function LearningPathDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [learningPath, setLearningPath] = useState<LearningPath | undefined>(undefined);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const isNew = id === 'new';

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
        <CardTitle>{isNew ? 'Tạo Lộ trình học tập mới' : 'Chỉnh sửa Lộ trình học tập'}</CardTitle>
        <CardDescription>
          {isNew ? 'Điền thông tin chi tiết để tạo một lộ trình học tập mới.' : 'Cập nhật chi tiết cho lộ trình học tập này.'}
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
