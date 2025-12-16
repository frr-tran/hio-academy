'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { getCourseById, Course, getLessonProgressForCourse, saveCertificate, getCertificate, CertificateData, markLessonProgress, LessonProgress } from '@/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { slugify } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Lock, Download, Loader2, FileText, Sparkles } from 'lucide-react';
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
  const { user, role, loading: authLoading } = useAuth();
  const { t, language } = useTranslation();
  const { toast } = useToast();

  const courseId = params.id as string;
  const fromPage = searchParams.get('from');
  const userIdForViewing = searchParams.get('userId');
  const certificateRef = useRef<HTMLDivElement>(null);

  const targetUserId = role === 'admin' && userIdForViewing ? userIdForViewing : user?.uid;


  const [course, setCourse] = useState<Course | null>(null);
  const [certificateData, setCertificateData] = useState<CertificateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEligible, setIsEligible] = useState(false);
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
  
  const handleGenerateNewCertificate = useCallback(async () => {
    if (!targetUserId || !course) return;

    setGenerating(true);
    try {
      const courseTitleForAI = typeof course.title === 'object' 
        ? ((course.title as any).en || (course.title as any).vi) 
        : course.title;

      // This part assumes we can get the target user's name, which might not be available.
      // For simplicity in debug, we'll use a placeholder if needed.
      const userNameForCert = certificateData?.userName || user?.displayName || 'Student';

      const result = await generateCertificate({
        userName: userNameForCert,
        courseTitle: courseTitleForAI,
      });

      const newCertificateData: Omit<CertificateData, 'id' | 'createdAt'> = {
        userId: targetUserId,
        courseId: course.id,
        courseTitle: course.title,
        userName: userNameForCert,
        completionDate: Timestamp.now(),
        congratulatoryMessage: result.congratulatoryMessage,
        certificateImageUrl: null,
      };

      const newCertId = await saveCertificate(newCertificateData);
      const finalCertData = {
        ...newCertificateData,
        id: newCertId,
        createdAt: Timestamp.now(),
      } as CertificateData;

      setCertificateData(finalCertData);
      setIsEligible(true);
      if (targetUserId === user?.uid) {
        setIsModalOpen(true);
      }

    } catch (error: any) {
        console.error('Lỗi trong quá trình tạo chứng chỉ mới:', error);
        toast({ variant: 'destructive', title: t('error'), description: `Không thể tạo chứng chỉ của bạn: ${error.message}` });
    } finally {
        setGenerating(false);
    }
  }, [targetUserId, course, toast, language, certificateData, user]);

  useEffect(() => {
    const checkEligibilityAndFetchCertificate = async () => {
      if (!targetUserId || !courseId || !role) return;
  
      setLoading(true);
      try {
          const fetchedCourse = await getCourseById(courseId);
          if (!fetchedCourse) {
              toast({ variant: 'destructive', title: t('error'), description: 'Không tìm thấy khóa học.' });
              router.push('/courses');
              return;
          }
          setCourse(fetchedCourse);
  
          const existingCert = await getCertificate(targetUserId, courseId);
          if (existingCert) {
              setCertificateData(existingCert);
              setIsEligible(true);
              // Only open modal automatically for the user themselves, not when admin is viewing
              if (targetUserId === user?.uid) {
                setIsModalOpen(true);
              }
              setLoading(false);
              return;
          }
  
          // Bypass eligibility check for admins and teachers
          if (role === 'admin' || role === 'teacher') {
              setIsEligible(true);
              setLoading(false);
              // Don't auto-generate, let them use the debug button
              return;
          }
  
          const totalModules = fetchedCourse.modules.length;
          const progressMap = await getLessonProgressForCourse(targetUserId, courseId);
          const completedModules = Array.from(progressMap.values()).filter(p => p.completed).length;
          const isCourseCompleted = totalModules > 0 ? completedModules >= totalModules : true;
          
          let isQuizCompleted = false;
          const hasQuiz = fetchedCourse.quiz && fetchedCourse.quiz.length > 0;
          if (hasQuiz) {
              const quizProgress = progressMap.get(`${courseId}_final_quiz`);
              if (quizProgress && quizProgress.quizScore && quizProgress.quizScore >= 80) {
                  isQuizCompleted = true;
              }
          } else {
              isQuizCompleted = true; // No quiz is considered passed
          }
          
          if (!isCourseCompleted || !isQuizCompleted) {
              setIsEligible(false);
              setLoading(false);
              return;
          }
  
          // User is eligible, generate certificate
          await handleGenerateNewCertificate();
  
      } catch (error: any) {
          console.error('Lỗi trong quá trình xử lý chứng chỉ:', error);
          toast({ variant: 'destructive', title: t('error'), description: `Không thể tải hoặc tạo chứng chỉ của bạn: ${error.message}` });
      } finally {
          setLoading(false);
      }
    };

    if (!authLoading && targetUserId) {
        checkEligibilityAndFetchCertificate();
    } else if (!authLoading && !user) {
        router.replace('/login');
    }
  }, [authLoading, user, targetUserId, courseId, role, toast, router, handleGenerateNewCertificate]);


  const backLink = fromPage === 'certificates' && role === 'user' ? '/certificates' : (role === 'admin' ? '/admin/certificates' : `/courses/${courseId}`);
  const backLinkText = fromPage === 'certificates' && role === 'user' ? 'back_to_certificates' : (role === 'admin' ? 'Back to All Certificates' : 'back_to_course');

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

  if (!isEligible) {
    const hasQuiz = course?.quiz && course.quiz.length > 0;

    return (
       <div className="text-center max-w-4xl mx-auto">
         <Card className="flex flex-col items-center justify-center p-8 text-center">
            <Lock className="w-16 h-16 text-primary mb-4" />
            <CardTitle className="text-2xl mb-2">{t('course_not_completed')}</CardTitle>
            <CardDescription className="mb-6">
                {hasQuiz ? t('must_complete_quiz_to_get_certificate') : t('must_complete_100_to_get_certificate')}
            </CardDescription>
            <Button asChild>
                <Link href={`/courses/${courseId}`}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    {t('back_to_course')}
                </Link>
            </Button>
            
             {(role === 'admin' || role === 'teacher') && (
                <div className="mt-8 border-t pt-6 w-full">
                    <p className="text-sm text-muted-foreground mb-4">Debug actions for Admins/Teachers:</p>
                    <Button variant="destructive" onClick={handleGenerateNewCertificate} disabled={generating}>
                        {generating ? <Loader2 className="animate-spin mr-2" /> : <Sparkles className="mr-2"/>}
                        Force Generate Certificate (Debug)
                    </Button>
                </div>
            )}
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
            <div className="flex items-center gap-2">
                 {(role === 'admin' || role === 'teacher') && (
                    <Button variant="secondary" onClick={handleGenerateNewCertificate} disabled={generating} size="sm">
                        {generating ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Sparkles className="mr-2 h-4 w-4"/>}
                        Regenerate
                    </Button>
                )}
                <Button onClick={handleDownload} disabled={isDownloading}>
                    {isDownloading ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                        <Download className="mr-2 h-4 w-4" />
                    )}
                    {t('download')}
                </Button>
            </div>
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
            <div className="text-center p-10">
                 {(role === 'admin' || role === 'teacher') && (
                    <div className="mt-8 border-t pt-6 w-full">
                        <p className="text-sm text-muted-foreground mb-4">This course has no certificate data yet. Use the debug button to create one.</p>
                        <Button variant="destructive" onClick={handleGenerateNewCertificate} disabled={generating}>
                            {generating ? <Loader2 className="animate-spin mr-2" /> : <Sparkles className="mr-2"/>}
                            Force Generate Certificate (Debug)
                        </Button>
                    </div>
                )}
            </div>
        )}
         {targetUserId === user?.uid && (
            <div className="mt-6 text-center">
                <Button variant="link" onClick={() => setIsModalOpen(true)}>
                    <FileText className="mr-2 h-4 w-4" />
                    Xem lại hướng dẫn đăng ký Hiocare
                </Button>
            </div>
         )}
    </div>
    <HiocareApplicationModal isOpen={isModalOpen} onOpenChange={setIsModalOpen} />
    </>
  );
}
