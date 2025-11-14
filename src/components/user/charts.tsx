
'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { CourseWithProgress } from '@/firebase/courses';
import { useTranslation } from '@/hooks/use-translation';


interface CourseProgressChartProps {
  courses: CourseWithProgress[];
}


export function CourseProgressChart({ courses }: CourseProgressChartProps) {
  const { language } = useTranslation();
  const chartData = courses.map(course => {
    const title = typeof course.title === 'object' ? (course.title as any)[language] : course.title;
    return {
      name: title.length > 20 ? `${title.substring(0, 20)}...` : title,
      progress: course.progress,
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tiến độ khóa học tổng thể</CardTitle>
        <CardDescription>Tiến độ của bạn trong tất cả các khóa học đã đăng ký.</CardDescription>
      </CardHeader>
      <CardContent>
        {courses.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} angle={-45} textAnchor="end" height={80} />
              <YAxis unit="%" />
              <Tooltip formatter={(value: number, name: string) => [`${value.toFixed(0)}%`, "Tiến độ"]}/>
              <Legend />
              <Bar dataKey="progress" fill="hsl(var(--primary))" name="Tiến độ" />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex items-center justify-center h-[300px] text-muted-foreground">
            <p>Bạn chưa đăng ký khóa học nào. Đăng ký một khóa học để xem tiến độ của bạn!</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
