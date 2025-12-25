
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PopupForm } from '@/components/admin/popup-form';
import { useTranslation } from '@/hooks/use-translation';

export default function NewPopupPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('popup_form_create_title')}</CardTitle>
        <CardDescription>
          {t('popup_form_create_desc')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PopupForm />
      </CardContent>
    </Card>
  );
}
