
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course, getLessonProgressForCourse, saveCertificate, getCertificate, CertificateData } from '@/lib/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { slugify } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Award, Lock, Download, Share2, Linkedin } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { generateCertificate } from '@/ai/flows/generate-certificate-flow';
import { Certificate } from '@/components/course/certificate';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toPng } from 'html-to-image';
import { Timestamp } from 'firebase/firestore';
import Link from 'next/link';


export default function CertificatePage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const courseId = (params.id as string).replace(/\.+$/, '');
  const certificateRef = useRef<HTMLDivElement>(null);


  const [course, setCourse] = useState<Course | null>(null);
  const [certificateData, setCertificateData] = useState<CertificateData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isCompleted, setIsCompleted] = useState(false);
  const [generating, setGenerating] = useState(false);

  const checkAndGenerateCertificate = useCallback(async () => {
    if (!user || !courseId) return;

    setLoading(true);
    try {
      // 1. Check for existing certificate
      const existingCert = await getCertificate(user.uid, courseId);
      if (existingCert) {
        setCertificateData(existingCert);
        setCourse(await getCourseById(courseId)); // Still need course title
        setIsCompleted(true);
        setLoading(false);
        return;
      }

      // 2. If no cert, verify completion status
      const [fetchedCourse, progressMap] = await Promise.all([
        getCourseById(courseId),
        getLessonProgressForCourse(user.uid, courseId),
      ]);

      if (!fetchedCourse) {
        toast({ variant: 'destructive', title: 'Lỗi', description: 'Không tìm thấy khóa học.' });
        router.push('/courses');
        return;
      }
      setCourse(fetchedCourse);

      const totalModules = fetchedCourse.modules.length;
      if (totalModules === 0) {
        setIsCompleted(false);
        setLoading(false);
        return;
      }

      const completedModules = fetchedCourse.modules.filter(
        (m) => progressMap.get(`${courseId}_${slugify(m.title)}`)?.completed
      ).length;

      const progressPercentage = (completedModules / totalModules) * 100;
      
      if (progressPercentage < 100) {
        setIsCompleted(false);
        setLoading(false);
        return;
      }
      
      setIsCompleted(true);
      setGenerating(true);

      // 3. Generate certificate message
      const result = await generateCertificate({
          userName: user.displayName || 'Student',
          courseTitle: fetchedCourse.title,
      });

      // 4. Find completion date
      let latestCompletion: Date | null = null;
      progressMap.forEach(progress => {
          if(progress.completed) {
              if(!latestCompletion || progress.updatedAt > latestCompletion) {
                  latestCompletion = progress.updatedAt;
              }
          }
      });
      const completionDate = latestCompletion ? Timestamp.fromDate(latestCompletion) : Timestamp.now();

      // 5. Save the new certificate data to Firestore
      const newCertificateData: Omit<CertificateData, 'id' | 'createdAt'> = {
        userId: user.uid,
        courseId: courseId,
        courseTitle: fetchedCourse.title,
        userName: user.displayName || 'Student',
        completionDate: completionDate,
        congratulatoryMessage: result.congratulatoryMessage,
      };

      await saveCertificate(user.uid, courseId, newCertificateData);
      
      // 6. Set state to display the new certificate
      setCertificateData({
        ...newCertificateData,
        id: `${user.uid}_${courseId}`,
        createdAt: Timestamp.now(),
      });

    } catch (error) {
      console.error('Lỗi trong quá trình xử lý chứng chỉ:', error);
      toast({ variant: 'destructive', title: 'Lỗi', description: 'Không thể tải hoặc tạo chứng chỉ của bạn.' });
    } finally {
      setLoading(false);
      setGenerating(false);
    }
  }, [user, courseId, toast, router]);

  useEffect(() => {
    if (!authLoading && user) {
      checkAndGenerateCertificate();
    } else if (!authLoading && !user) {
        router.replace('/login');
    }
  }, [authLoading, user, checkAndGenerateCertificate, router]);

  const handleDownload = useCallback(async () => {
    if (!certificateRef.current || !course) return;
  
    try {
      const dataUrl = await toPng(certificateRef.current, { cacheBust: true });
      const link = document.createElement('a');
      link.download = `${slugify(course.title)}-certificate.png`;
      link.href = dataUrl;
      link.click();
      toast({ title: 'Bắt đầu tải xuống', description: 'Chứng chỉ của bạn đang được tải xuống.' });
    } catch (error) {
       console.error('Tải xuống không thành công:', error);
       toast({ variant: 'destructive', title: 'Tải xuống không thành công', description: 'Không thể tải xuống hình ảnh chứng chỉ.' });
    }
  }, [course, toast]);

  const handleShare = useCallback(async (platform: 'facebook' | 'linkedin') => {
    if (!certificateData || !certificateRef.current || !course) return;

    // 1. Generate image and start download
    try {
        const dataUrl = await toPng(certificateRef.current, { cacheBust: true });
        const link = document.createElement('a');
        link.download = `${slugify(course.title)}-certificate.png`;
        link.href = dataUrl;
        link.click();
        toast({
            title: "Chứng chỉ đã được tải xuống!",
            description: "Vui lòng đính kèm hình ảnh vào bài đăng của bạn.",
            duration: 8000,
        });
    } catch (error) {
        console.error('Lỗi tạo ảnh chứng chỉ:', error);
        toast({ variant: 'destructive', title: 'Lỗi chia sẻ', description: 'Không thể tạo hình ảnh chứng chỉ để chia sẻ.' });
        return; // Stop if image generation fails
    }

    // 2. Open social media share dialog in a new tab
    const shareText = `Tôi vừa hoàn thành khóa học "${certificateData.courseTitle}" trên HioAcademy!`;
    const appUrl = "https://hio.academy"; // Replace with your actual app URL if needed

    let shareUrl = '';

    if (platform === 'facebook') {
      // Facebook's sharer.php doesn't allow pre-filling the text body anymore, but quote still works.
      shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(appUrl)}&quote=${encodeURIComponent(shareText)}`;
    } else if (platform === 'linkedin') {
      // LinkedIn allows pre-filling text content.
      shareUrl = `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(appUrl)}&title=${encodeURIComponent(`Chứng chỉ hoàn thành: ${certificateData.courseTitle}`)}&summary=${encodeURIComponent(shareText)}&source=HioAcademy`;
    }

    if (shareUrl) {
      window.open(shareUrl, '_blank', 'noopener,noreferrer,width=600,height=400');
    }
  }, [certificateData, course, toast]);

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
            <CardTitle className="text-2xl mb-2">Khóa học chưa hoàn thành</CardTitle>
            <CardDescription className="mb-6">Bạn phải hoàn thành 100% khóa học để nhận được chứng chỉ.</CardDescription>
            <Button asChild>
                <Link href={`/courses/${courseId}`}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Trở lại khóa học
                </Link>
            </Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => router.push(`/courses/${courseId}`)}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Trở lại khóa học
            </Button>
            <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => handleShare('facebook')}>
                    <Share2 className="mr-2 h-4 w-4" />
                    Facebook
                </Button>
                <Button variant="outline" onClick={() => handleShare('linkedin')}>
                    <Linkedin className="mr-2 h-4 w-4" />
                    LinkedIn
                </Button>
                <Button onClick={handleDownload}>
                    <Download className="mr-2 h-4 w-4" />
                    Tải xuống
                </Button>
            </div>
        </div>
        {certificateData && (
            <Certificate 
                ref={certificateRef}
                courseTitle={certificateData.courseTitle}
                userName={certificateData.userName}
                completionDate={certificateData.completionDate.toDate()}
                congratulatoryMessage={certificateData.congratulatoryMessage}
            />
        )}
    </div>
  );
}
