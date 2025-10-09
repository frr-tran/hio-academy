
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course, getLessonProgressForCourse, saveCertificate, getCertificate, CertificateData, uploadCertificateImage } from '@/lib/firebase/courses';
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

  // This effect runs after a new certificate is generated and rendered.
  // It then captures it as an image, uploads it, and saves the public URL.
  useEffect(() => {
    const captureAndSaveImageUrl = async () => {
      if (certificateData && !certificateData.certificateImageUrl && certificateRef.current && user) {
        try {
          const dataUrl = await toPng(certificateRef.current, { cacheBust: true, pixelRatio: 2 });
          const { downloadURL, storagePath } = await uploadCertificateImage(user.uid, courseId, dataUrl);
          
          // Save the new image URL back to the certificate document
          await saveCertificate(user.uid, courseId, { certificateImageUrl: downloadURL, storagePath });

          // Update local state to include the new URL for immediate use
          setCertificateData(prev => prev ? { ...prev, certificateImageUrl: downloadURL, storagePath } : null);
          
          toast({
            title: "Đã tạo URL chia sẻ",
            description: "Chứng chỉ của bạn hiện đã sẵn sàng để chia sẻ công khai.",
          });

        } catch (error) {
          console.error("Không thể tạo và lưu URL hình ảnh chứng chỉ:", error);
          toast({
            variant: "destructive",
            title: "Lỗi tạo ảnh",
            description: "Không thể tạo ảnh chứng chỉ để chia sẻ."
          });
        }
      }
    };

    // We add a small delay to ensure the component is fully rendered before capturing
    const timer = setTimeout(captureAndSaveImageUrl, 500);
    return () => clearTimeout(timer);

  }, [certificateData, user, courseId, toast]);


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

      // 5. Save the new certificate data to Firestore (without image URL yet)
      const newCertificateData: Omit<CertificateData, 'id' | 'createdAt' | 'certificateImageUrl'> = {
        userId: user.uid,
        courseId: courseId,
        courseTitle: fetchedCourse.title,
        userName: user.displayName || 'Student',
        completionDate: completionDate,
        congratulatoryMessage: result.congratulatoryMessage,
      };

      await saveCertificate(user.uid, courseId, newCertificateData);
      
      // 6. Set state to display the new certificate, which will trigger the useEffect to capture the image
      setCertificateData({
        ...newCertificateData,
        id: `${user.uid}_${courseId}`,
        createdAt: Timestamp.now(),
        certificateImageUrl: null,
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
    if (!authLoading) {
      if (user) {
        checkAndGenerateCertificate();
      } else {
        router.replace('/login');
      }
    }
  }, [authLoading, user, checkAndGenerateCertificate, router]);

  const handleDownload = useCallback(async () => {
    if (!certificateRef.current || !course) return;
  
    try {
      const dataUrl = await toPng(certificateRef.current, { cacheBust: true, pixelRatio: 2 });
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

  const handleShare = useCallback((platform: 'facebook' | 'linkedin') => {
    if (!certificateData || !course) return;
    
    const { certificateImageUrl } = certificateData;

    if (!certificateImageUrl) {
        toast({
            variant: "destructive",
            title: "URL hình ảnh chưa sẵn sàng",
            description: "Vui lòng đợi một lát để URL chia sẻ được tạo và thử lại.",
        });
        return;
    }

    const shareText = `Tôi vừa hoàn thành khóa học "${certificateData.courseTitle}" trên HioAcademy! #HioAcademy`;
    const appUrl = window.location.origin;

    let shareUrl = '';

    if (platform === 'facebook') {
      // Facebook doesn't reliably use the 'u' parameter for the image.
      // The best we can do is open the sharer with a quote and hope the user pastes the image URL.
      // For a better experience, developers might use the Facebook Graph API, which requires app setup.
      shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(certificateImageUrl)}&quote=${encodeURIComponent(shareText)}`;
    } else if (platform === 'linkedin') {
      // LinkedIn has deprecated post inspector and image sharing via URL parameters.
      // The official way is via their API. We'll open the composer with pre-filled text.
       shareUrl = `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(appUrl)}&title=${encodeURIComponent(`Chứng chỉ hoàn thành: ${certificateData.courseTitle}`)}&summary=${encodeURIComponent(shareText)}&source=HioAcademy`;

       toast({
         title: "Sẵn sàng chia sẻ trên LinkedIn!",
         description: "Sao chép link ảnh vào bài đăng của bạn: " + certificateImageUrl,
         duration: 10000,
       });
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
