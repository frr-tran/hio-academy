
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { getCourseById, Course, getLessonProgressForCourse, saveCertificate, getCertificate, CertificateData } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { slugify } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Lock, Download, Loader2, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { generateCertificate } from '@/ai/flows/generate-certificate-flow';
import { Certificate } from '@/components/course/certificate';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Timestamp } from 'firebase/firestore';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { HiocareApplicationModal } from '@/components/course/hiocare-application-modal';


export default function CertificatePage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { t, language } = useTranslation();
  const { toast } = useToast();

  const courseId = params.id as string;
  const fromPage = searchParams.get('from');
  const certificateRef = useRef<HTMLDivElement>(null);


  const [course, setCourse] = useState<Course | null>(null);
  const [certificateData, setCertificateData] = useState<CertificateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isCompleted, setIsCompleted] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);


  const handleDownload = async () => {
    if (!certificateRef.current || !certificateData) {
        toast({
            variant: 'destructive',
            title: t('download_failed'),
            description: t('could_not_prepare_download'),
        });
        return;
    }

    setIsDownloading(true);

    try {
        const { default: html2canvas } = await import('html2canvas');
        const canvas = await html2canvas(certificateRef.current, {
            scale: 2, // Increase resolution
            useCORS: true,
            backgroundColor: null, // Use the component's background
        });
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;

        const date = certificateData.completionDate.toDate();
        const formattedDate = `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
        const safeName = slugify(certificateData.userName);
        const courseTitle = typeof certificateData.courseTitle === 'object' 
            ? (certificateData.courseTitle[language] || (certificateData.courseTitle as any).vi) 
            : certificateData.courseTitle;
        const safeCourseName = slugify(courseTitle);

        link.download = `HioAcademy_${safeName}_${safeCourseName}_${formattedDate}_Certificate.png`;

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    } catch (error) {
        console.error("Error generating certificate image:", error);
        toast({
            variant: 'destructive',
            title: t('download_failed'),
            description: t('could_not_prepare_download'),
        });
    } finally {
        setIsDownloading(false);
    }
  };

  const checkAndGenerateCertificate = useCallback(async () => {
    if (!user || !courseId) return;

    setLoading(true);
    try {
      const fetchedCourse = await getCourseById(courseId);
      if (!fetchedCourse) {
        toast({ variant: 'destructive', title: t('error'), description: 'Không tìm thấy khóa học.' });
        router.push('/courses');
        return;
      }
      setCourse(fetchedCourse);

      // Fetch certificate from the correct user-specific sub-collection using raw courseId
      const existingCert = await getCertificate(user.uid, courseId);
      
      const isMessageInvalid = !existingCert?.congratulatoryMessage || 
          (typeof existingCert.congratulatoryMessage !== 'object' && typeof existingCert.congratulatoryMessage !== 'string');
      const isTitleInvalid = !existingCert?.courseTitle || 
          (typeof existingCert.courseTitle !== 'object' && typeof existingCert.courseTitle !== 'string');

      const needsRegeneration = existingCert && (isMessageInvalid || isTitleInvalid);

      if (existingCert && !needsRegeneration) {
        setCertificateData(existingCert);
        setIsCompleted(true);
        setIsModalOpen(true);
        setLoading(false);
        return;
      }

      // If needs regeneration, we proceed as if creating a new one but with existing data
      if (needsRegeneration) {
        setGenerating(true);
        const courseTitleForAI = typeof fetchedCourse.title === 'object' ? ((fetchedCourse.title as any).en || (fetchedCourse.title as any).vi) : fetchedCourse.title;
        const result = await generateCertificate({
            userName: user.displayName || 'Student',
            courseTitle: courseTitleForAI,
        });

        const newCertData: CertificateData = { 
            ...(existingCert || {} as CertificateData),
            userId: user.uid,
            courseId: courseId,
            userName: existingCert?.userName || user.displayName || 'Student',
            completionDate: existingCert?.completionDate || Timestamp.now(),
            congratulatoryMessage: result.congratulatoryMessage,
            courseTitle: fetchedCourse.title,
            id: existingCert?.id || '',
            createdAt: existingCert?.createdAt || Timestamp.now(),
            certificateImageUrl: existingCert?.certificateImageUrl || null
        };
        await saveCertificate(user.uid, courseId, newCertData);
        setCertificateData(newCertData);
        setIsCompleted(true);
        setIsModalOpen(true);
        setGenerating(false);
        setLoading(false);
        return;
      }

      let isCourseCompleted = false;
      const totalModules = fetchedCourse.modules.length;
      if (totalModules === 0) {
        isCourseCompleted = true;
      } else {
        const progressMap = await getLessonProgressForCourse(user.uid, courseId);
        const completedModules = fetchedCourse.modules.filter(
          (m) => {
            const titleVi = typeof m.title === 'object' ? (m.title as any).vi : m.title;
            const lessonKey = `${courseId}_${slugify(titleVi)}`;
            return progressMap.get(lessonKey)?.completed;
          }
        ).length;
        
        if (completedModules >= totalModules) {
            isCourseCompleted = true;
        }
      }

      if (!isCourseCompleted) {
        setIsCompleted(false);
        setLoading(false);
        return;
      }

      setIsCompleted(true);
      setGenerating(true);
      setIsModalOpen(true);

      const courseTitleForAI = typeof fetchedCourse.title === 'object' ? ((fetchedCourse.title as any).en || (fetchedCourse.title as any).vi) : fetchedCourse.title;
      const result = await generateCertificate({
          userName: user.displayName || 'Student',
          courseTitle: courseTitleForAI,
      });

      let completionDate = Timestamp.now();
      if (totalModules > 0) {
        const progressMap = await getLessonProgressForCourse(user.uid, courseId);
        let latestCompletion: Date | null = null;
        progressMap.forEach(progress => {
            if(progress.completed && progress.updatedAt) {
                const progressDate = progress.updatedAt;
                if(!latestCompletion || progressDate > latestCompletion) {
                    latestCompletion = progressDate;
                }
            }
        });
        if (latestCompletion) {
            completionDate = Timestamp.fromDate(latestCompletion);
        }
      }

      const newCertificateData: Omit<CertificateData, 'id' | 'createdAt'> = {
        userId: user.uid,
        courseId: courseId,
        courseTitle: fetchedCourse.title,
        userName: user.displayName || 'Student',
        completionDate: completionDate,
        congratulatoryMessage: result.congratulatoryMessage,
        certificateImageUrl: null,
      };

      const newCertId = await saveCertificate(user.uid, courseId, newCertificateData);
      
      const savedCert = await getCertificate(user.uid, courseId);
      if (savedCert) {
        setCertificateData(savedCert);
      } else {
        // Fallback in case getCertificate is slow
        setCertificateData({
            ...newCertificateData,
            id: newCertId,
            createdAt: Timestamp.now(),
        } as CertificateData);
      }


    } catch (error) {
      console.error('Lỗi trong quá trình xử lý chứng chỉ:', error);
      toast({ variant: 'destructive', title: t('error'), description: 'Không thể tải hoặc tạo chứng chỉ của bạn.' });
    } finally {
      setLoading(false);
      setGenerating(false);
    }
  }, [user, courseId, toast, router, t, language]);


  useEffect(() => {
    if (!authLoading) {
      if (user) {
        checkAndGenerateCertificate();
      } else {
        router.replace('/login');
      }
    }
  }, [authLoading, user, checkAndGenerateCertificate, router]);

  const backLink = fromPage === 'certificates' ? '/certificates' : `/courses/${courseId}`;
  const backLinkText = fromPage === 'certificates' ? 'back_to_certificates' : 'back_to_course';

  if (loading || authLoading || generating) {
    return (
      <div className="max-w-4xl mx-auto p-4 sm:p-6 md:p-8">
         <Skeleton className="h-8 w-48 mb-6" />
         <div className="border-2 border-dashed rounded-lg p-8">
            <div className="flex flex-col items-center text-center space-y-6">
                <Skeleton className="h-12 w-3/4" />
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-24 w-24 rounded-full" />
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-5 w-5/6" />
            </div>
         </div>
      </div>
    );
  }

  if (!isCompleted) {
    return (
       <div className="text-center max-w-4xl mx-auto">
         <Card className="flex flex-col items-center justify-center p-8 text-center">
            <Lock className="w-16 h-16 text-primary mb-4" />
            <CardTitle className="text-2xl mb-2">{t('course_not_completed')}</CardTitle>
            <CardDescription className="mb-6">{t('must_complete_100_to_get_certificate')}</CardDescription>
            <Button asChild>
                <Link href={`/courses/${courseId}`}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    {t('back_to_course')}
                </Link>
            </Button>
        </Card>
      </div>
    )
  }
  
  const getDisplayValue = (field: any) => {
    if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
      return field[language] || field.vi;
    }
    return field || '';
  };
  
  const displayMessage = getDisplayValue(certificateData?.congratulatoryMessage);
  const displayCourseTitle = getDisplayValue(certificateData?.courseTitle);

  return (
    <>
    <div className="max-w-4xl mx-auto">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" asChild>
                <Link href={backLink}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    {t(backLinkText)}
                </Link>
            </Button>
            <Button onClick={handleDownload} disabled={isDownloading}>
                {isDownloading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                    <Download className="mr-2 h-4 w-4" />
                )}
                {t('download')}
            </Button>
        </div>
        {certificateData && displayMessage && displayCourseTitle ? (
            <Certificate 
                ref={certificateRef}
                courseTitle={displayCourseTitle}
                userName={certificateData.userName}
                completionDate={certificateData.completionDate.toDate()}
                congratulatoryMessage={displayMessage}
            />
        ) : (
            <div className="text-center">
                <p>Đang tải dữ liệu chứng chỉ...</p>
            </div>
        )}
         <div className="mt-6 text-center">
          <Button variant="link" onClick={() => setIsModalOpen(true)}>
            <FileText className="mr-2 h-4 w-4" />
            Xem lại hướng dẫn đăng ký Hiocare
          </Button>
        </div>
    </div>
    <HiocareApplicationModal isOpen={isModalOpen} onOpenChange={setIsModalOpen} />
    </>
  );
}
