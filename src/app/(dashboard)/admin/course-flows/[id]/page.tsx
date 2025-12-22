'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CourseFlowForm } from '@/components/admin/course-flow-form';
import { useTranslation } from '@/hooks/use-translation';
import { getCourseFlowById, CourseFlow } from '@/firebase/course-flows';
import { Skeleton } from '@/components/ui/skeleton';

export default function EditCourseFlowPage() {
  const { t } = useTranslation();
  const params = useParams();
  const flowId = params.id as string;
  const [flow, setFlow] = useState<CourseFlow | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!flowId) return;

    async function fetchFlow() {
      try {
        const fetchedFlow = await getCourseFlowById(flowId);
        if (fetchedFlow) {
          setFlow(fetchedFlow);
        } else {
          console.error("Không tìm thấy course flow!");
        }
      } catch (error) {
        console.error("Lỗi tải course flow:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchFlow();
  }, [flowId]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Chỉnh sửa Course Flow</CardTitle>
        <CardDescription>
          Cập nhật chi tiết cho flow của bạn.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : (
          <CourseFlowForm flow={flow} />
        )}
      </CardContent>
    </Card>
  );
}
