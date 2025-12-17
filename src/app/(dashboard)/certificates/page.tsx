'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { getUserCertificates, CertificateData } from '@/firebase/courses';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Award, Calendar, FileText } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { format } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import Link from 'next/link';

export default function CertificatesPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const locale = language === 'vi' ? vi : enUS;

  const [certificates, setCertificates] = useState<CertificateData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // This guard is critical. We must wait until auth is no longer loading AND the user object is available.
    if (authLoading || !user?.uid) {
      // If auth is still loading or user is not fully authenticated, do nothing.
      // Setting loading to true ensures we show a skeleton loader.
      setLoading(true);
      return;
    }

    const fetchCertificates = async () => {
      setLoading(true);
      try {
        // Now that we're sure user exists, we can safely make the authenticated call.
        const userCerts = await getUserCertificates(user.uid);
        // This is the fix: Replace the state instead of appending to it.
        setCertificates(userCerts);
      } catch (error) {
        console.error('Failed to fetch certificates:', error);
        toast({
          variant: 'destructive',
          title: t('error'),
          description: t('certs_load_error'),
        });
      } finally {
        setLoading(false);
      }
    };

    fetchCertificates();
  }, [user, authLoading, t, toast]);

  const mostRecentCertificate = certificates[0] ?? null;

  const getDisplayValue = (field: any) => {
    if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
      return field[language] || field.vi;
    }
    return field || '';
  };

  if (loading || authLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-8 w-48" />
        <div className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('my_certificates')}</CardTitle>
          <CardDescription>{t('certs_page_desc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="bg-muted/50">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{t('certs_total_earned')}</CardTitle>
                <Award className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{certificates.length}</div>
              </CardContent>
            </Card>
            <Card className="bg-muted/50">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{t('certs_most_recent')}</CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                {mostRecentCertificate ? (
                  <>
                    <div className="text-md font-bold truncate">{getDisplayValue(mostRecentCertificate.courseTitle)}</div>
                    <p className="text-xs text-muted-foreground">{format(mostRecentCertificate.completionDate.toDate(), 'PPP', { locale })}</p>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('certs_no_certs_yet')}</p>
                )}
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle>{t('all_my_certificates')}</CardTitle>
        </CardHeader>
        <CardContent>
            {certificates.length > 0 ? (
                <div className="space-y-4">
                    {certificates.map(cert => (
                        <Link
                            key={cert.id}
                            href={`/courses/${cert.courseId}/certificate?from=certificates`}
                            className="block rounded-lg border p-4 transition-colors hover:bg-muted/50"
                        >
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                                <div className="flex-1">
                                    <h3 className="font-semibold text-primary">{getDisplayValue(cert.courseTitle)}</h3>
                                    <p className="text-sm text-muted-foreground">{t('certs_completed_on')}: {format(cert.completionDate.toDate(), 'PPP', { locale })}</p>
                                </div>
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    <FileText className="h-4 w-4" />
                                    <span>{t('view_certificate')}</span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            ) : (
                <div className="text-center py-10">
                    <p className="text-muted-foreground">{t('certs_no_certs_yet_desc')}</p>
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
