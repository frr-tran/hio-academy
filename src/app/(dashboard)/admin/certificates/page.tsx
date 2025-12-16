'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { getAllCertificates, CertificateData } from '@/firebase/courses';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Award, Calendar, FileText, User } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { format } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

export default function AdminCertificatesPage() {
  const { user, role, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const { t, language } = useTranslation();
  const router = useRouter();
  const locale = language === 'vi' ? vi : enUS;

  const [certificates, setCertificates] = useState<CertificateData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (role !== 'admin') {
      router.replace('/dashboard');
      return;
    }

    const fetchCertificates = async () => {
      setLoading(true);
      try {
        const allCerts = await getAllCertificates();
        setCertificates(allCerts);
      } catch (error) {
        console.error('Failed to fetch all certificates:', error);
        toast({
          variant: 'destructive',
          title: t('error'),
          description: "Could not load the list of all certificates.",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchCertificates();
  }, [user, role, authLoading, t, toast, router]);
  
  const getDisplayValue = (field: any) => {
    if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
      return field[language] || field.vi;
    }
    return field || '';
  };

  if (loading || authLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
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
          <CardTitle>Certificate Management</CardTitle>
          <CardDescription>View and manage all certificates issued across the platform.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Student</TableHead>
                            <TableHead>Course</TableHead>
                            <TableHead>Completion Date</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {certificates.length > 0 ? (
                            certificates.map(cert => (
                                <TableRow key={cert.id}>
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <Avatar className="h-9 w-9">
                                                <AvatarImage src={`https://picsum.photos/seed/${cert.userId}/40/40`} />
                                                <AvatarFallback>{getInitials(cert.userName)}</AvatarFallback>
                                            </Avatar>
                                            <div className="font-medium">{cert.userName}</div>
                                        </div>
                                    </TableCell>
                                    <TableCell>{getDisplayValue(cert.courseTitle)}</TableCell>
                                    <TableCell>{format(cert.completionDate.toDate(), 'PPP', { locale })}</TableCell>
                                    <TableCell className="text-right">
                                        <Link href={`/courses/${cert.courseId}/certificate?userId=${cert.userId}`} passHref>
                                            <Button variant="ghost" size="sm">
                                                <FileText className="h-4 w-4 mr-2" />
                                                View
                                            </Button>
                                        </Link>
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={4} className="h-24 text-center">
                                    No certificates have been issued yet.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </CardContent>
      </Card>
    </div>
  );
}
