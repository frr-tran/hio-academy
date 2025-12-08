'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FileUploader } from '@/components/admin/file-uploader';
import { useTranslation } from '@/hooks/use-translation';

export default function UploadFilePage() {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('upload_file')}</CardTitle>
        <CardDescription>
          {t('upload_file_desc')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FileUploader />
      </CardContent>
    </Card>
  );
}
