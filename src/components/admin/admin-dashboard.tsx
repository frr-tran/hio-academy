
'use client';

import { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { ArrowRight, BookCopy, Users as UsersIcon, UserPlus, ListOrdered, CheckCircle, Edit } from 'lucide-react';
import { getAllUsers, UserProfile } from '@/firebase/auth';
import { getAllCourses, Course, getEnrollmentCountForCourse } from '@/firebase/courses';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { formatDistanceToNow } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';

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
  const { language, t } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const [users, courses] = await Promise.all([
          getAllUsers(),
          getAllCourses(undefined, 'admin'),
        ]);
        
        const coursesWithEnrollments = await Promise.all(
            courses.map(async (course) => {
                const enrollmentCount = await getEnrollmentCountForCourse(course.id);
                return {
                    ...course,
                    enrollmentCount,
                };
            })
        );
        
        setAllCourses(coursesWithEnrollments);
        setAllUsers(users);

        setStats({
          totalUsers: users.length,
          publishedCourses: courses.filter(c => c.status === 'published').length,
          draftCourses: courses.filter(c => c.status === 'draft').length,
          totalEnrollments: coursesWithEnrollments.reduce((acc, c) => acc + c.enrollmentCount, 0),
        });

      } catch (error) {
        console.error("Không thể tìm nạp dữ liệu bảng điều khiển quản trị:", error);
        toast({
          variant: 'destructive',
          title: 'Lỗi tải bảng điều khiển',
          description: 'Đã xảy ra sự cố khi tìm nạp dữ liệu bảng điều khiển.',
        });
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [toast]);

  const roleDistribution = useMemo(() => {
    const distribution = [
      { name: 'Người dùng', count: 0 },
      { name: 'Giáo viên', count: 0 },
      { name: 'Quản trị viên', count: 0 },
    ];

    allUsers.forEach(user => {
      if (user.role === 'user') distribution[0].count++;
      else if (user.role === 'teacher') distribution[1].count++;
      else if (user.role === 'admin') distribution[2].count++;
    });

    return distribution;
  }, [allUsers]);

  const recentUsers = useMemo(() => {
    return [...allUsers].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 5);
  }, [allUsers]);
  
  const topCourses = useMemo(() => {
    return [...allCourses].sort((a, b) => b.enrollmentCount - a.enrollmentCount).slice(0, 5);
  }, [allCourses]);

  const getCourseTitle = (course: Course) => {
    if (typeof course.title === 'object' && course.title !== null) {
      return (course.title as any)[language] || (course.title as any).vi;
    }
    return course.title as string;
  };

  return (
    <div className="space-y-6">
      <CardHeader className="px-0">
        <CardTitle className="text-3xl font-headline">Bảng điều khiển quản trị</CardTitle>
        <CardDescription>Tổng quan về nền tảng HioAcademy của bạn.</CardDescription>
      </CardHeader>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tổng số người dùng</CardTitle>
            <UsersIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{stats.totalUsers}</div>}
            <p className="text-xs text-muted-foreground">tất cả người dùng đã đăng ký</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Khóa học đã xuất bản</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{stats.publishedCourses}</div>}
            <p className="text-xs text-muted-foreground">hiện đang trực tuyến</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Khóa học nháp</CardTitle>
            <Edit className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{stats.draftCourses}</div>}
            <p className="text-xs text-muted-foreground">đang phát triển</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tổng số lượt đăng ký</CardTitle>
            <UserPlus className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{stats.totalEnrollments}</div>}
            <p className="text-xs text-muted-foreground">trên tất cả các khóa học</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top 5 khóa học</CardTitle>
            <CardDescription>Các khóa học phổ biến nhất theo số lượt đăng ký.</CardDescription>
          </CardHeader>
          <CardContent>
             {loading ? <Skeleton className="w-full h-[250px]" /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Khóa học</TableHead>
                      <TableHead className="text-right">Lượt đăng ký</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topCourses.map(course => (
                      <TableRow key={course.id}>
                        <TableCell>
                          <div className="font-medium">{getCourseTitle(course)}</div>
                          <div className="text-sm text-muted-foreground">bởi {course.createdBy ? `${course.createdBy.substring(0,6)}...` : 'N/A'}</div>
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
                    Xem tất cả khóa học <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Phân phối vai trò người dùng</CardTitle>
            <CardDescription>Phân tích chi tiết vai trò người dùng trên nền tảng.</CardDescription>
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
                        <Bar dataKey="count" fill="hsl(var(--primary))" name="Số lượng" />
                    </BarChart>
                </ResponsiveContainer>
             )}
          </CardContent>
        </Card>
      </div>
      
       <Card>
          <CardHeader>
            <CardTitle>Người dùng gần đây</CardTitle>
            <CardDescription>Những người dùng mới nhất đã tham gia nền tảng.</CardDescription>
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
                                {formatDistanceToNow(user.createdAt, { addSuffix: true, locale })}
                             </div>
                         </div>
                    ))}
                </div>
            )}
          </CardContent>
          <CardFooter>
            <Button asChild className="w-full">
                <Link href="/admin/users">
                    Xem tất cả người dùng <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
          </CardFooter>
        </Card>
    </div>
  );
}
