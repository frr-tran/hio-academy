
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  getCourseById,
  getEnrolledUsersForCourse,
  getStudentProgressForCourse,
  Course,
} from '@/lib/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { UserProfile } from '@/lib/firebase/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Users, CheckCircle, Percent } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';


interface EnrolledUser extends UserProfile {
    enrolledAt: Date;
    progress: number;
}

export default function CourseAnalyticsPage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const courseId = params.id as string;

  const [course, setCourse] = useState<Course | null>(null);
  const [enrolledUsers, setEnrolledUsers] = useState<EnrolledUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      if (!user || !courseId) return;
      setLoading(true);
      try {
        const [courseData, usersData, progressData] = await Promise.all([
          getCourseById(courseId),
          getEnrolledUsersForCourse(courseId),
          getStudentProgressForCourse(courseId),
        ]);

        if (!courseData) {
          toast({ variant: 'destructive', title: 'Error', description: 'Course not found.' });
          router.replace('/admin/courses');
          return;
        }
        setCourse(courseData);

        const progressMap = new Map(progressData.map(p => [p.userId, p.progress]));

        const combinedUsers = usersData.map(u => ({
          ...u,
          progress: progressMap.get(u.uid) || 0,
        }));
        
        setEnrolledUsers(combinedUsers);

      } catch (error) {
        console.error('Failed to fetch analytics data:', error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not load analytics data.' });
      } finally {
        setLoading(false);
      }
    }
    if (!authLoading) {
      fetchData();
    }
  }, [courseId, user, authLoading, router, toast]);

  const { totalEnrollments, completedCount, averageProgress } = useMemo(() => {
    if (enrolledUsers.length === 0) {
      return { totalEnrollments: 0, completedCount: 0, averageProgress: 0 };
    }
    const completed = enrolledUsers.filter(u => u.progress === 100).length;
    const totalProgress = enrolledUsers.reduce((acc, u) => acc + u.progress, 0);
    const avg = totalProgress / enrolledUsers.length;
    return {
      totalEnrollments: enrolledUsers.length,
      completedCount: completed,
      averageProgress: avg,
    };
  }, [enrolledUsers]);

  const progressChartData = useMemo(() => {
    const bins = [
      { name: '0-20%', count: 0 },
      { name: '21-40%', count: 0 },
      { name: '41-60%', count: 0 },
      { name: '61-80%', count: 0 },
      { name: '81-100%', count: 0 },
    ];

    enrolledUsers.forEach(user => {
      const p = user.progress;
      if (p <= 20) bins[0].count++;
      else if (p <= 40) bins[1].count++;
      else if (p <= 60) bins[2].count++;
      else if (p <= 80) bins[3].count++;
      else bins[4].count++;
    });

    return bins;
  }, [enrolledUsers]);

  if (loading || authLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!course) {
    return <div>Course not found.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
            <h1 className="text-3xl font-bold tracking-tight">{course.title}</h1>
            <p className="text-muted-foreground">Analytics Overview</p>
        </div>
        <Button variant="outline" onClick={() => router.push('/admin/courses')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Courses
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Enrollments</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalEnrollments}</div>
            <p className="text-xs text-muted-foreground">students</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Completions</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completedCount}</div>
             <p className="text-xs text-muted-foreground">
                {totalEnrollments > 0 ? `${((completedCount / totalEnrollments) * 100).toFixed(0)}% completion rate` : 'No enrollments yet'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Progress</CardTitle>
            <Percent className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{averageProgress.toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">across all students</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Student Progress Distribution</CardTitle>
          <CardDescription>Number of students in each progress bracket.</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={progressChartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="count" fill="hsl(var(--primary))" name="Number of Students" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
          <CardTitle>Enrolled Students</CardTitle>
           <CardDescription>
                Showing {enrolledUsers.length} enrolled student{enrolledUsers.length !== 1 ? 's' : ''}.
           </CardDescription>
        </CardHeader>
        <CardContent>
            <div className="rounded-md border">
            <Table>
                <TableHeader>
                <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Enrolled On</TableHead>
                    <TableHead className="text-right">Progress</TableHead>
                </TableRow>
                </TableHeader>
                <TableBody>
                {enrolledUsers.length > 0 ? (
                    enrolledUsers
                    .sort((a, b) => b.progress - a.progress)
                    .map((student) => (
                    <TableRow key={student.uid}>
                        <TableCell>
                        <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9">
                                <AvatarImage src={`https://picsum.photos/seed/${student.uid}/40/40`} />
                                <AvatarFallback>{getInitials(student.name)}</AvatarFallback>
                            </Avatar>
                            <div className="font-medium">{student.name}</div>
                            </div>
                        </TableCell>
                        <TableCell>
                        {format(student.enrolledAt, 'PPP')}
                        </TableCell>
                        <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                                <span className="font-medium tabular-nums">{student.progress.toFixed(0)}%</span>
                                <Progress value={student.progress} className="w-24" />
                            </div>
                        </TableCell>
                    </TableRow>
                    ))
                ) : (
                    <TableRow>
                    <TableCell colSpan={3} className="h-24 text-center">
                        No students are enrolled in this course yet.
                    </TableCell>
                    </TableRow>
                )}
                </TableBody>
            </Table>
            </div>
        </CardContent>
      </Card>
    </div>
  );
}
