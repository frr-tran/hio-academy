
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { getCourseById, Course, getLessonProgressForCourse, saveCertificate, getCertificate, CertificateData } from '@/firebase/courses';
import { getCourseFlowById } from '@/firebase/course-flows';
import { useAuth } from '@/hooks/use-auth';
import { slugify } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Lock, Download, Loader2, Sparkles, Award, PanelTopOpen } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { generateCertificate } from '@/ai/flows/generate-certificate-flow';
import { Certificate } from '@/components/course/certificate';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Timestamp, doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import Link from 'next/link';
import { useTranslation } from '@/hooks/use-translation';
import { Popup, getPopupById } from '@/firebase/popups';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter
} from "@/components/ui/dialog";
import { initializeFirebase } from '@/firebase';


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
  const [activePopup, setActivePopup] = useState<Popup | null>(null);
  const [popupContext, setPopupContext] = useState<{ popupId: string; flowId: string } | null>(null);

  const getDisplayValue = (field: any) => {
    if (typeof field === 'object' && field !== null && (field.vi || field.en)) {
      return field[language] || field.vi;
    }
    return field || '';
  };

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
        const courseTitle = getDisplayValue(certificateData.courseTitle);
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

  const triggerAfterCertificationActions = useCallback(async (currentCourse: Course) => {
    if (!currentCourse.courseFlowId || !user) return;

    const { firestore } = initializeFirebase();
    const flowSubmissionRef = doc(firestore, `courses/${currentCourse.id}/flowSubmissions/${user.uid}`);
    const flowSubmissionSnap = await getDoc(flowSubmissionRef);
    
    if (!flowSubmissionSnap.exists()) return;

    const flowData = flowSubmissionSnap.data();

    const afterCertTrigger = flowData?.triggerGroups.find((tg: any) => tg.triggerType === 'after-certification');
    
    if (afterCertTrigger && afterCertTrigger.actions.length > 0) {
        const popupAction = afterCertTrigger.actions.find((a: any) => a.type === 'popup-display');
        
        if (popupAction && popupAction.config?.popupId && popupAction.status !== 'passed') {
            const popupData = await getPopupById(popupAction.config.popupId);
            if (popupData) {
                setPopupContext({ popupId: popupAction.config.popupId, flowId: currentCourse.courseFlowId });
                setTimeout(() => {
                    setActivePopup(popupData);
                }, 500);
            }
        }
    }
}, [user]);
  
  const handleGenerateNewCertificate = useCallback(async (isForced = false) => {
    if (!targetUserId || !course) return;

    setGenerating(true);
    try {
      const courseTitleForAI = typeof course.title === 'object' 
        ? ((course.title as any).en || (course.title as any).vi) 
        : course.title;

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
      
      // Fix: Trigger after-cert actions immediately after certificate creation
      triggerAfterCertificationActions(course);

    } catch (error: any) {
        console.error('Lỗi trong quá trình tạo chứng chỉ mới:', error);
        toast({ variant: 'destructive', title: t('error'), description: `Không thể tạo chứng chỉ của bạn: ${error.message}` });
    } finally {
        generating && setGenerating(false);
    }
  }, [targetUserId, course, toast, language, certificateData, user, triggerAfterCertificationActions, generating]);


 const handleConfirmPopup = useCallback(async () => {
    if (!user || !courseId || !popupContext) {
        setActivePopup(null);
        return;
    }

    const { firestore } = initializeFirebase();
    const flowSubmissionRef = doc(firestore, `courses/${courseId}/flowSubmissions/${user.uid}`);
    
    try {
        const flowSubmissionSnap = await getDoc(flowSubmissionRef);
        if (flowSubmissionSnap.exists()) {
            const flowData = flowSubmissionSnap.data();
            const updatedGroups = flowData.triggerGroups.map((group: any) => {
                if (group.triggerType === 'after-certification') {
                    return {
                        ...group,
                        actions: group.actions.map((act: any) => {
                            if (act.type === 'popup-display' && act.config?.popupId === popupContext.popupId) {
                                return { ...act, status: 'passed', updatedAt: new Date() };
                            }
                            return act;
                        })
                    };
                }
                return group;
            });
            await updateDoc(flowSubmissionRef, { triggerGroups: updatedGroups });
        }
        setActivePopup(null);
        setPopupContext(null);
    } catch (error) {
        console.error("Error marking popup as passed:", error);
        toast({
            variant: "destructive",
            title: "Error",
            description: "Could not save your action. Please try again.",
        });
    }
}, [user, courseId, popupContext, toast]);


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
              triggerAfterCertificationActions(fetchedCourse); // Trigger actions if cert exists
              setLoading(false);
              return;
          }
  
          if (role === 'admin' || role === 'teacher') {
              setIsEligible(true);
              setLoading(false);
              return;
          }
  
          const totalModules = fetchedCourse.modules.length;
          const progressMap = await getLessonProgressForCourse(targetUserId, courseId);
          const completedModules = Array.from(progressMap.values()).filter(p => p.completed).length;
          const isCourseCompleted = totalModules > 0 ? completedModules >= totalModules : true;
          
          let hasPassedAllRequirements = true;

          if (fetchedCourse.courseFlowId) {
            const { firestore } = initializeFirebase();
            const flowSubmissionRef = doc(firestore, 'courses', courseId, 'flowSubmissions', targetUserId);
            const flowSubmissionSnap = await getDoc(flowSubmissionRef);
            
            if (flowSubmissionSnap.exists()) {
                const flowSubmissionData = flowSubmissionSnap.data();
                const afterLearningTrigger = flowSubmissionData.triggerGroups?.find((tg: any) => tg.triggerType === 'after-learning');
                if (afterLearningTrigger?.actions?.length > 0) {
                    for (const action of afterLearningTrigger.actions) {
                        if (action.status !== 'passed' && action.status !== 'approved' && action.status !== 'auto-passed') {
                            hasPassedAllRequirements = false;
                            break;
                        }
                    }
                }
            } else {
                const flowDef = await getCourseFlowById(fetchedCourse.courseFlowId);
                if (flowDef?.triggerGroups.some(tg => tg.triggerType === 'after-learning' && tg.actions.length > 0)) {
                    hasPassedAllRequirements = false;
                }
            }
          }

          setIsEligible(isCourseCompleted && hasPassedAllRequirements);
  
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
  }, [authLoading, user, targetUserId, courseId, role, toast, router, triggerAfterCertificationActions]);


  const backLink = fromPage === 'certificates' && role === 'user' ? '/certificates' : (role === 'admin' || role === 'teacher' ? '/admin/certificates' : `/courses/${courseId}`);
  const backLinkText = fromPage === 'certificates' && role === 'user' ? 'back_to_certificates' : (role === 'admin' || role === 'teacher' ? 'Back to All Certificates' : 'back_to_course');

  if (loading || authLoading) {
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

  if (certificateData) {
    const displayMessage = getDisplayValue(certificateData.congratulatoryMessage);
    const displayCourseTitle = getDisplayValue(certificateData.courseTitle);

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
          <Certificate 
              ref={certificateRef}
              courseTitle={displayCourseTitle}
              userName={certificateData.userName}
              completionDate={certificateData.completionDate.toDate()}
              congratulatoryMessage={displayMessage}
          />
          {activePopup && (
              <div className="mt-6 p-4 bg-blue-100 dark:bg-blue-900/50 border border-blue-200 dark:border-blue-800 rounded-lg">
                <h4 className="font-bold text-blue-800 dark:text-blue-200">{t('req_dialog_step_after_cert')}</h4>
                <p className="text-sm text-blue-700 dark:text-blue-300 mb-4">Các bước tiếp theo bạn có thể thực hiện.</p>
                <div className="flex items-center justify-between p-2 rounded-md bg-background">
                    <div className="flex items-center gap-2">
                        <PanelTopOpen className="h-5 w-5 text-primary" />
                        <span className="font-medium">{getDisplayValue(activePopup.title)}</span>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => {
                        const newPath = `/courses/${courseId}?showPopup=${popupContext?.popupId}`;
                        // This will trigger the popup dialog in the course viewer page
                        router.push(newPath);
                    }}>
                        Xem Popup
                        <ArrowLeft className="ml-2 h-4 w-4 transform rotate-180" />
                    </Button>
                </div>
              </div>
            )}
      </div>
      
      <Dialog open={!!activePopup} onOpenChange={(isOpen) => !isOpen && setActivePopup(null)}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{getDisplayValue(activePopup?.title)}</DialogTitle>
            </DialogHeader>
            {activePopup?.contentType === 'html' ? (
                <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: getDisplayValue(activePopup?.content) }} />
            ) : (
                <p className="whitespace-pre-wrap">{getDisplayValue(activePopup?.content)}</p>
            )}
            <DialogFooter>
                <Button onClick={handleConfirmPopup}>{t('close')}</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
      </>
    );
  }

  if (!isEligible) {
    return (
       <div className="text-center max-w-4xl mx-auto">
         <Card className="flex flex-col items-center justify-center p-8 text-center">
            <Lock className="w-16 h-16 text-primary mb-4" />
            <CardTitle className="text-2xl mb-2">{t('course_not_completed')}</CardTitle>
            <CardDescription className="mb-6">
                {t('must_complete_100_to_get_certificate')}
            </CardDescription>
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
  
  return (
    <div className="text-center max-w-4xl mx-auto">
        <Card className="flex flex-col items-center justify-center p-8 text-center">
            <Award className="w-16 h-16 text-yellow-500 mb-4" />
            <CardTitle className="text-2xl mb-2">{t('congratulations')}</CardTitle>
            <CardDescription className="mb-6">
                {t('you_are_eligible_for_certificate')}
            </CardDescription>
            
            <Button onClick={() => handleGenerateNewCertificate()} disabled={generating}>
                {generating ? <Loader2 className="animate-spin mr-2" /> : <Sparkles className="mr-2"/>}
                {t('get_your_certificate')}
            </Button>
        </Card>
    </div>
  );
}
