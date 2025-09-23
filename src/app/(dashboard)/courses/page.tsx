
'use client';

import { useState, useEffect } from 'react';
import { getPublishedCourses, Course } from '@/lib/firebase/courses';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import Link from 'next/link';

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCourses() {
      try {
        const fetchedCourses = await getPublishedCourses();
        setCourses(fetchedCourses);
      } catch (error) {
        console.error('Failed to fetch courses:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchCourses();
  }, []);

  const getLevelVariant = (level: Course['level']) => {
    switch (level) {
      case 'beginner': return 'secondary';
      case 'intermediate': return 'default';
      case 'advanced': return 'destructive';
      default: return 'outline';
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Courses</h1>
        <p className="text-muted-foreground">Browse and enroll in our available courses.</p>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-40 w-full rounded-md" />
                <Skeleton className="h-6 w-3/4 mt-4" />
                <Skeleton className="h-4 w-1/4" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : courses.length > 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => (
            <Link href={`/courses/${course.id}`} key={course.id} className="block hover:shadow-lg transition-shadow duration-200 rounded-lg">
              <Card className="h-full flex flex-col">
                <CardHeader className="p-0">
                  <div className="relative w-full h-48">
                    <Image
                      src={course.videoUrl ? `https://picsum.photos/seed/${course.id}/400/300` : "https://picsum.photos/seed/placeholder/400/300"}
                      alt={course.title}
                      fill
                      className="object-cover rounded-t-lg"
                      data-ai-hint="online course"
                    />
                  </div>
                  <div className="p-6">
                    <div className="flex justify-between items-start">
                        <CardTitle className="text-xl mb-2">{course.title}</CardTitle>
                        <Badge variant={getLevelVariant(course.level)} className="capitalize shrink-0">{course.level}</Badge>
                    </div>
                    <CardDescription className="line-clamp-3">{course.description}</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="flex-grow flex items-end">
                    {/* Future actions like "View Course" button can go here */}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-20">
          <p>No courses available at the moment. Please check back later!</p>
        </div>
      )}
    </div>
  );
}
