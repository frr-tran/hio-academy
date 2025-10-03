'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course, getLessonProgressForCourse } from '@/lib/firebase/courses';
import { useAuth } from '@/hooks/use-auth';
import { slugify } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Award, Lock, Share2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { generateCertificate } from '@/ai/flows/generate-certificate-flow';
import { Certificate } from '@/components/course/certificate';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toPng } from 'html-to-image';


export default function CertificatePage() {
  const params = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const courseId = params.id as string;
  const certificateRef = useRef<HTMLDivElement>(null);


  const [course, setCourse] = useState<Course | null>(null);
  const [completionDate, setCompletionDate] = useState<Date | null>(null);
  const [congratulatoryMessage, setCongratulatoryMessage] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [isCompleted, setIsCompleted] = useState(false);
  const [generating, setGenerating] = useState(false);

  const checkCompletionStatus = useCallback(async () => {
    if (!user || !courseId) return;

    setLoading(true);
    try {
      const [fetchedCourse, progressMap] = await Promise.all([
        getCourseById(courseId),
        getLessonProgressForCourse(user.uid, courseId),
      ]);

      if (!fetchedCourse) {
        toast({ variant: 'destructive', title: 'Error', description: 'Course not found.' });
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
      
      if (progressPercentage >= 100) {
        setIsCompleted(true);
        let latestCompletion: Date | null = null;
        progressMap.forEach(progress => {
            if(progress.completed) {
                if(!latestCompletion || progress.updatedAt > latestCompletion) {
                    latestCompletion = progress.updatedAt;
                }
            }
        });
        setCompletionDate(latestCompletion);
      } else {
        setIsCompleted(false);
      }
    } catch (error) {
      console.error('Failed to verify course completion:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not verify your course completion status.' });
    } finally {
      setLoading(false);
    }
  }, [user, courseId, toast, router]);

  useEffect(() => {
    if (!authLoading) {
      checkCompletionStatus();
    }
  }, [authLoading, checkCompletionStatus]);

  const handleGenerateCertificate = useCallback(async () => {
    if (!user?.displayName || !course?.title) return;
    setGenerating(true);
    try {
        const result = await generateCertificate({
            userName: user.displayName,
            courseTitle: course.title,
        });
        setCongratulatoryMessage(result.congratulatoryMessage);
    } catch(error) {
        console.error("Certificate generation failed", error);
        toast({ variant: 'destructive', title: 'Generation Failed', description: 'Could not generate the certificate message.'});
        // Fallback message
        setCongratulatoryMessage(`Congratulations on your hard work and dedication in completing the "${course.title}" course. This achievement is a testament to your commitment to learning.`);
    } finally {
        setGenerating(false);
    }
  }, [user, course, toast]);

  useEffect(() => {
    if(isCompleted && !congratulatoryMessage && !generating) {
        handleGenerateCertificate();
    }
  }, [isCompleted, congratulatoryMessage, generating, handleGenerateCertificate]);

  const handleShare = useCallback(async () => {
    if (!certificateRef.current || !course || !user) return;
  
    const courseTitle = course.title;
    const shareUrl = window.location.href;
  
    // Convert the certificate div to a PNG image
    const dataUrl = await toPng(certificateRef.current, { cacheBust: true });
    
    // Convert data URL to a Blob
    const blob = await (await fetch(dataUrl)).blob();
    const imageFile = new File([blob], `${slugify(courseTitle)}-certificate.png`, { type: blob.type });

    // Use Web Share API if available
    if (navigator.share && navigator.canShare({ files: [imageFile] })) {
      try {
        await navigator.share({
          title: `I completed the ${courseTitle} course!`,
          text: `I just finished the "${courseTitle}" course on HioAcademy. Check out my certificate!`,
          url: shareUrl,
          files: [imageFile],
        });
        toast({ title: 'Shared successfully!', description: 'Your certificate has been shared.' });
      } catch (error) {
        console.error('Sharing failed:', error);
        toast({ variant: 'destructive', title: 'Sharing failed', description: 'There was an error trying to share your certificate.' });
      }
    } else {
      // Fallback to simple download
      try {
        const link = document.createElement('a');
        link.download = `${slugify(courseTitle)}-certificate.png`;
        link.href = dataUrl;
        link.click();
      } catch (error) {
         console.error('Download failed:', error);
         toast({ variant: 'destructive', title: 'Download failed', description: 'Could not download the certificate image.' });
      }
    }
  }, [course, user, toast]);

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
            <CardTitle className="text-2xl mb-2">Course Not Completed</CardTitle>
            <CardDescription className="mb-6">You must complete 100% of the course to receive a certificate.</CardDescription>
            <Button asChild>
                <Link href={`/courses/${courseId}`}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Course
                </Link>
            </Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto">
        <div className="mb-4 flex justify-between">
            <Button variant="ghost" onClick={() => router.push(`/courses/${courseId}`)}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Course
            </Button>
            <Button onClick={handleShare}>
                <Share2 className="mr-2 h-4 w-4" />
                Share
            </Button>
        </div>
        {course && user && (
            <Certificate 
                ref={certificateRef}
                courseTitle={course.title}
                userName={user.displayName || 'Student'}
                completionDate={completionDate}
                congratulatoryMessage={congratulatoryMessage}
            />
        )}
    </div>
  );
}
