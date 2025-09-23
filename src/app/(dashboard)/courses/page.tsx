'use client';

import { useState, useEffect, useCallback } from 'react';
import { getAllCourses, Course } from '@/lib/firebase/courses';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Video, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import Image from 'next/image';
import { Input } from '@/components/ui/input';

export default function CoursesPage() {
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [filteredCourses, setFilteredCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const { toast } = useToast();

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const fetchedCourses = await getAllCourses();
      const publicCourses = fetchedCourses.filter(course => course.isPublic && course.status === 'published');
      setAllCourses(publicCourses);
      setFilteredCourses(publicCourses);
    } catch (error) {
      console.error('Failed to fetch courses:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load course data.',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  useEffect(() => {
    const lowercasedQuery = searchTerm.toLowerCase();
    const results = allCourses.filter(course =>
      course.title.toLowerCase().includes(lowercasedQuery) ||
      course.description.toLowerCase().includes(lowercasedQuery) ||
      course.level.toLowerCase().includes(lowercasedQuery)
    );
    setFilteredCourses(results);
  }, [searchTerm, allCourses]);


  const getLevelVariant = (level: Course['level']) => {
    switch (level) {
      case 'beginner': return 'secondary';
      case 'intermediate': return 'default';
      case 'advanced': return 'destructive';
      default: return 'outline';
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl font-headline">Explore Our Courses</CardTitle>
          <CardDescription>Browse through our catalog of high-quality courses to expand your knowledge.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative mb-4 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search courses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 w-full"
            />
          </div>
        </CardContent>
      </Card>
      
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-40 w-full rounded-lg" />
              </CardHeader>
              <CardContent className="space-y-4">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-6 w-20" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredCourses.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => (
            <Link href={`/courses/${course.id}`} key={course.id} className="block group">
              <Card className="h-full flex flex-col transition-all duration-200 group-hover:shadow-lg group-hover:border-primary">
                <CardHeader className="p-0">
                  <div className="aspect-video w-full rounded-t-lg overflow-hidden bg-muted flex items-center justify-center">
                    {course.videoUrl ? (
                         <video
                            src={`${course.videoUrl}#t=0.1`}
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                    ) : (
                        <Image 
                            src={`https://picsum.photos/seed/${course.id}/400/225`}
                            width={400}
                            height={225}
                            alt={course.title}
                            className="w-full h-full object-cover"
                            data-ai-hint="online course"
                        />
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col flex-1 p-4">
                  <Badge variant={getLevelVariant(course.level)} className="capitalize w-fit mb-2">{course.level}</Badge>
                  <CardTitle className="text-lg font-semibold leading-snug group-hover:text-primary transition-colors">{course.title}</CardTitle>
                  <CardDescription className="mt-1 line-clamp-3 text-sm flex-grow">{course.description}</CardDescription>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="h-48 flex items-center justify-center text-center">
            <p className="text-muted-foreground">No courses found matching your search. <br /> Check back later for new content!</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
