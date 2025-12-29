
'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AppointmentSettingForm } from '@/components/admin/appointment-setting-form';
import { useTranslation } from '@/hooks/use-translation';
import { getAppointmentSettingById, AppointmentSetting } from '@/firebase/appointment-settings';
import { Skeleton } from '@/components/ui/skeleton';

export default function EditAppointmentSettingPage() {
  const { t } = useTranslation();
  const params = useParams();
  const settingId = params.id as string;
  const [setting, setSetting] = useState<AppointmentSetting | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!settingId) return;

    async function fetchSetting() {
      try {
        const fetchedSetting = await getAppointmentSettingById(settingId);
        if (fetchedSetting) {
          setSetting(fetchedSetting);
        } else {
          console.error(t('appointment_settings_edit_error_load'));
        }
      } catch (error) {
        console.error(t('appointment_settings_edit_error_fetch'), error);
      } finally {
        setLoading(false);
      }
    }

    fetchSetting();
  }, [settingId, t]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('appointment_settings_form_edit_title')}</CardTitle>
        <CardDescription>
          {t('appointment_settings_form_edit_desc')}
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
          <AppointmentSettingForm setting={setting} />
        )}
      </CardContent>
    </Card>
  );
}

    