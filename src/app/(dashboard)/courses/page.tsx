'use client';

import { useState, useEffect, useCallback } from 'react';
import { getAllCourses, Course, enrollInCourse, getUserEnrolledCourses } from '@/lib/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Loader2, Search, CheckCircle, ArrowRight } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import Image from 'next/image';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';

export default function CoursesPage() {
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [filteredCourses, setFilteredCourses] = useState<Course[]>([]);
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [enrolling, setEnrolling] = useState<string | null>(null);
  
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const fetchedCourses = await getAllCourses();
      setAllCourses(fetchedCourses);
      setFilteredCourses(fetchedCourses);
    } catch (error) {
      console.error('Failed to fetch courses:', error);
      toast({
        variant: 'destructive',
        title: 'Error Loading Courses',
        description: 'There was a problem fetching the course catalog.',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const fetchEnrollments = useCallback(async () => {
    if (user) {
      try {
        const enrolledIds = await getUserEnrolledCourses(user.uid);
        setEnrolledCourseIds(new Set(enrolledIds));
      } catch (error) {
        console.error('Failed to fetch enrollments:', error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Could not load your enrollment status for courses.',
        });
      }
    }
  }, [user, toast]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  useEffect(() => {
    if (!authLoading) {
      fetchEnrollments();
    }
  }, [authLoading, fetchEnrollments]);

  useEffect(() => {
    const lowercasedQuery = searchTerm.toLowerCase();
    const results = allCourses.filter(course =>
      course.title.toLowerCase().includes(lowercasedQuery) ||
      course.description.toLowerCase().includes(lowercasedQuery) ||
      course.level.toLowerCase().includes(lowercasedQuery)
    );
    setFilteredCourses(results);
  }, [searchTerm, allCourses]);

  const handleEnroll = async (courseId: string) => {
    if (!user) {
        toast({ variant: "destructive", title: "Not logged in", description: "You must be logged in to enroll." });
        return;
    }
    setEnrolling(courseId);
    try {
        await enrollInCourse(user.uid, courseId);
        setEnrolledCourseIds(prev => new Set(prev).add(courseId));
        toast({ title: "Enrolled!", description: "You have successfully enrolled in the course." });
        router.push(`/courses/${courseId}`);
    } catch (error) {
        console.error("Enrollment failed:", error);
        toast({ variant: "destructive", title: "Enrollment Failed", description: "Could not enroll in the course." });
    } finally {
        setEnrolling(null);
    }
  }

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
      
      {loading || authLoading ? (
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
              </CardContent>
              <CardFooter>
                 <Skeleton className="h-10 w-full" />
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : filteredCourses.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => (
            <Card key={course.id} className="h-full flex flex-col transition-all duration-200 hover:shadow-lg hover:border-primary">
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
                  <CardTitle className="text-lg font-semibold leading-snug transition-colors">{course.title}</CardTitle>
                  <CardDescription className="mt-1 line-clamp-3 text-sm flex-grow">{course.description}</CardDescription>
                </CardContent>
                <CardFooter>
                    {enrolledCourseIds.has(course.id) ? (
                        <Button asChild className="w-full" variant="outline">
                            <Link href={`/courses/${course.id}`}>
                                <CheckCircle className="mr-2 h-4 w-4" /> View Course
                            </Link>
                        </Button>
                    ) : (
                        <Button className="w-full" onClick={() => handleEnroll(course.id)} disabled={enrolling === course.id}>
                            {enrolling === course.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-2 h-4 w-4" />}
                            Enroll
                        </Button>
                    )}
                </CardFooter>
            </Card>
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
