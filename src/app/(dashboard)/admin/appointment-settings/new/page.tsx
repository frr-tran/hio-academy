
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AppointmentSettingForm } from '@/components/admin/appointment-setting-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewAppointmentSettingPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('appointment_settings_form_create_title')}</CardTitle>
        <CardDescription>
          {t('appointment_settings_form_create_desc')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AppointmentSettingForm />
      </CardContent>
    </Card>
  );
}

    