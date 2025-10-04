
'use client';

import { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { ArrowRight, BookCopy, Users as UsersIcon, UserPlus, ListOrdered, CheckCircle, Edit } from 'lucide-react';
import { getAllUsers, UserProfile } from '@/lib/firebase/auth';
import { getAllCourses, getTotalEnrollments, Course, getCourseEnrollmentCounts } from '@/lib/firebase/courses';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatDistanceToNow } from 'date-fns';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

interface CourseWithEnrollment extends Course {
    enrollmentCount: number;
}

export function AdminDashboard() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ 
      totalUsers: 0, 
      publishedCourses: 0, 
      draftCourses: 0, 
      totalEnrollments: 0 
  });
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allCourses, setAllCourses] = useState<CourseWithEnrollment[]>([]);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const [users, courses, totalEnrollments] = await Promise.all([
          getAllUsers(),
          getAllCourses(undefined, 'admin'),
          getTotalEnrollments(),
        ]);
        
        const courseIds = courses.map(c => c.id);
        const enrollmentCounts = await getCourseEnrollmentCounts(courseIds);
        
        const coursesWithEnrollments = courses.map(course => ({
          ...course,
          enrollmentCount: enrollmentCounts.get(course.id) || 0,
        }));

        setAllCourses(coursesWithEnrollments);
        setAllUsers(users);

        setStats({
          totalUsers: users.length,
          publishedCourses: courses.filter(c => c.status === 'published').length,
          draftCourses: courses.filter(c => c.status === 'draft').length,
          totalEnrollments: totalEnrollments,
        });

      } catch (error) {
        console.error("Failed to fetch admin dashboard data:", error);
        toast({
          variant: 'destructive',
          title: 'Error Loading Dashboard',
          description: 'There was a problem fetching dashboard data.',
        });
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [toast]);

  const roleDistribution = useMemo(() => {
    const distribution = [
      { name: 'Users', count: 0 },
      { name: 'Teachers', count: 0 },
      { name: 'Admins', count: 0 },
    ];

    allUsers.forEach(user => {
      if (user.role === 'user') distribution[0].count++;
      else if (user.role === 'teacher') distribution[1].count++;
      else if (user.role === 'admin') distribution[2].count++;
    });

    return distribution;
  }, [allUsers]);

  const recentUsers = useMemo(() => {
    return [...allUsers].sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis()).slice(0, 5);
  }, [allUsers]);
  
  const topCourses = useMemo(() => {
    return [...allCourses].sort((a, b) => b.enrollmentCount - a.enrollmentCount).slice(0, 5);
  }, [allCourses]);

  return (
    <div className="space-y-6">
      <CardHeader className="px-0">
        <CardTitle className="text-3xl font-headline">Admin Dashboard</CardTitle>
        <CardDescription>An overview of your HioAcademy platform.</CardDescription>
      </CardHeader>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <UsersIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{stats.totalUsers}</div>}
            <p className="text-xs text-muted-foreground">all registered users</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Published Courses</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{stats.publishedCourses}</div>}
            <p className="text-xs text-muted-foreground">currently live</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Draft Courses</CardTitle>
            <Edit className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{stats.draftCourses}</div>}
            <p className="text-xs text-muted-foreground">in development</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Enrollments</CardTitle>
            <UserPlus className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{stats.totalEnrollments}</div>}
            <p className="text-xs text-muted-foreground">across all courses</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top 5 Courses</CardTitle>
            <CardDescription>The most popular courses by enrollment.</CardDescription>
          </CardHeader>
          <CardContent>
             {loading ? <Skeleton className="w-full h-[250px]" /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Course</TableHead>
                      <TableHead className="text-right">Enrollments</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topCourses.map(course => (
                      <TableRow key={course.id}>
                        <TableCell>
                          <div className="font-medium">{course.title}</div>
                          <div className="text-sm text-muted-foreground">by {course.createdBy ? `${course.createdBy.substring(0,6)}...` : 'N/A'}</div>
                        </TableCell>
                        <TableCell className="text-right font-bold text-lg">{course.enrollmentCount}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
             )}
          </CardContent>
           <CardFooter>
            <Button asChild className="w-full">
                <Link href="/admin/courses">
                    View All Courses <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>User Role Distribution</CardTitle>
            <CardDescription>A breakdown of user roles on the platform.</CardDescription>
          </CardHeader>
          <CardContent>
             {loading ? <Skeleton className="w-full h-[320px]" /> : (
                <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={roleDistribution} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="count" fill="hsl(var(--primary))" name="Count" />
                    </BarChart>
                </ResponsiveContainer>
             )}
          </CardContent>
        </Card>
      </div>
      
       <Card>
          <CardHeader>
            <CardTitle>Recent Users</CardTitle>
            <CardDescription>The latest users who have joined the platform.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
                <div className="space-y-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                </div>
            ) : (
                <div className="space-y-4">
                    {recentUsers.map(user => (
                         <div key={user.uid} className="flex items-center">
                             <Avatar className="h-9 w-9">
                                 <AvatarImage src={`https://picsum.photos/seed/${user.uid}/40/40`} />
                                <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                             </Avatar>
                             <div className="ml-4 space-y-1">
                                <p className="text-sm font-medium leading-none">{user.name}</p>
                                <p className="text-sm text-muted-foreground">{user.email}</p>
                             </div>
                             <div className="ml-auto font-medium text-sm text-muted-foreground">
                                {formatDistanceToNow(user.createdAt.toDate(), { addSuffix: true })}
                             </div>
                         </div>
                    ))}
                </div>
            )}
          </CardContent>
          <CardFooter>
            <Button asChild className="w-full">
                <Link href="/admin/users">
                    View All Users <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
          </CardFooter>
        </Card>
    </div>
  );

    