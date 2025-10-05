'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Course } from '@/lib/firebase/courses';

interface CourseWithProgress extends Course {
  progress: number;
}

interface CourseProgressChartProps {
  courses: CourseWithProgress[];
}


export function CourseProgressChart({ courses }: CourseProgressChartProps) {
  const chartData = courses.map(course => ({
    course: course.title,
    progress: course.progress,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tiến độ khóa học</CardTitle>
        <CardDescription>Tiến độ của bạn trong các khóa học đã đăng ký.</CardDescription>
      </CardHeader>
      <CardContent>
        {courses.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData} layout="vertical" margin={{ left: 20, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" domain={[0, 100]} unit="%" />
              <YAxis dataKey="course" type="category" width={120} tick={{ overflow: 'visible', textAnchor: 'end' }} />
              <Tooltip formatter={(value: number) => [`${value.toFixed(0)}%`, "Tiến độ"]}/>
              <Legend />
              <Bar dataKey="progress" fill="hsl(var(--primary))" name="Tiến độ" barSize={20} />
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
