'use client';

import { FileUploader } from '@/components/admin/file-uploader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/hooks/use-translation';

export default function UploadPage() {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>File Uploader</CardTitle>
        <CardDescription>Upload files to Firebase Storage and get a shareable URL.</CardDescription>
      </CardHeader>
      <CardContent>
        <FileUploader />
      </CardContent>
    </Card>
  );
}
