'use client';

import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Upload, Copy, Check } from 'lucide-react';
import { uploadFile } from '@/firebase/storage';
import { useTranslation } from '@/hooks/use-translation';
import { Card, CardContent } from '../ui/card';
import { initializeFirebase } from '@/firebase';

export function FileUploader() {
  const [file, setFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [downloadURL, setDownloadURL] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [debugInfo, setDebugInfo] = useState<string | null>(null);
  const { toast } = useToast();
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setDownloadURL(null);
      setUploadProgress(0);
      setDebugInfo(null);
    }
  };

  const handleUpload = async () => {
    if (!file) {
      toast({
        variant: 'destructive',
        title: t('error'),
        description: t('no_file_selected'),
      });
      return;
    }

    setIsLoading(true);
    setUploadProgress(0);
    setDownloadURL(null);

    // --- Generate and display debug info ---
    const { storage } = initializeFirebase();
    const bucketName = storage.app.options.storageBucket;
    const gsUri = bucketName ? `gs://${bucketName}` : 'N/A';
    const debugMessage = `Uploading to bucket: ${gsUri}\nPath: general-uploads\nFile: ${file.name}`;
    setDebugInfo(debugMessage);
    // --- End debug info ---

    try {
      const url = await uploadFile(file, 'general-uploads', (progress) => {
        setUploadProgress(progress);
      });
      setDownloadURL(url);
      toast({
        title: t('upload_success'),
        description: t('file_uploaded_successfully'),
      });
    } catch (error) {
      console.error('File upload failed:', error);
      toast({
        variant: 'destructive',
        title: t('upload_failed'),
        description: t('error_during_upload'),
      });
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleCopy = () => {
    if (!downloadURL) return;
    navigator.clipboard.writeText(downloadURL);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
     toast({
        description: t('url_copied'),
      });
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div 
        className="relative flex flex-col items-center justify-center w-full p-8 border-2 border-dashed rounded-lg cursor-pointer hover:bg-muted/50"
        onClick={() => fileInputRef.current?.click()}
      >
        <Upload className="w-12 h-12 text-muted-foreground" />
        <p className="mt-4 text-center text-muted-foreground">
          {file ? file.name : t('drag_drop_or_click')}
        </p>
        <Input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileChange}
          disabled={isLoading}
        />
      </div>

      {file && (
        <div className="space-y-4">
          <Button onClick={handleUpload} disabled={isLoading || !file} className="w-full">
            {isLoading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-2 h-4 w-4" />
            )}
            {isLoading ? `${t('uploading')} (${uploadProgress.toFixed(0)}%)` : t('upload_now')}
          </Button>

          {isLoading && <Progress value={uploadProgress} />}
        </div>
      )}

      {debugInfo && (
        <Card className="bg-muted/50">
            <CardContent className="p-4">
                <p className="text-sm font-semibold text-foreground mb-2">Debug Console</p>
                <pre className="text-xs text-muted-foreground bg-background p-3 rounded-md whitespace-pre-wrap">
                    <code>{debugInfo}</code>
                </pre>
            </CardContent>
        </Card>
      )}

      {downloadURL && (
         <Card>
          <CardContent className="p-4">
            <p className="text-sm font-semibold text-green-600 mb-2">{t('upload_complete')}</p>
            <div className="flex items-center gap-2">
                 <Input
                    readOnly
                    value={downloadURL}
                    className="flex-1 h-9 bg-muted"
                />
                <Button onClick={handleCopy} size="icon" variant="ghost">
                    {isCopied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                </Button>
            </div>
          </CardContent>
         </Card>
      )}
    </div>
  );
}
