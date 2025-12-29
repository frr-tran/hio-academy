'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AppointmentSettingForm } from '@/components/admin/appointment-setting-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewAppointmentSettingPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tạo Cài đặt Lịch hẹn mới</CardTitle>
        <CardDescription>
          Định cấu hình một bộ quy tắc đặt lịch hẹn có thể tái sử dụng.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AppointmentSettingForm />
      </CardContent>
    </Card>
  );
}
