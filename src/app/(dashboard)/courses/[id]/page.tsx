'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCourseById, Course, Module } from '@/lib/firebase/courses';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { File as FileIcon, Link as LinkIcon, Type, Video as VideoIcon, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function CourseViewerPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [course, setCourse] = useState<Course | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCourse() {
      try {
        const fetchedCourse = await getCourseById(id);
        if (fetchedCourse && fetchedCourse.isPublic && fetchedCourse.status === 'published') {
          setCourse(fetchedCourse);
        } else {
            // Handle course not found or not accessible
            router.replace('/courses');
        }
      } catch (error) {
        console.error('Failed to fetch course:', error);
      } finally {
        setLoading(false);
      }
    }
    if (id) {
      fetchCourse();
    }
  }, [id, router]);

  const getLevelVariant = (level: Course['level']) => {
    switch(level) {
        case 'beginner': return 'secondary';
        case 'intermediate': return 'default';
        case 'advanced': return 'destructive';
        default: return 'outline';
    }
  }

  const renderModuleIcon = (type: Module['type']) => {
    switch (type) {
      case 'text':
        return <Type className="h-5 w-5 mr-3 text-primary" />;
      case 'videoUrl':
        return <LinkIcon className="h-5 w-5 mr-3 text-primary" />;
      case 'videoUpload':
        return <VideoIcon className="h-5 w-5 mr-3 text-primary" />;
      case 'file':
        return <FileIcon className="h-5 w-5 mr-3 text-primary" />;
      default:
        return null;
    }
  }

  const renderModuleContent = (module: Module) => {
    switch (module.type) {
        case 'text':
            return <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: module.content.replace(/\n/g, '<br />') }} />;
        case 'videoUrl':
            return (
                <div className="aspect-video">
                    <iframe 
                        src={module.content}
                        className="w-full h-full rounded-lg"
                        title={module.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                        allowFullScreen>
                    </iframe>
                </div>
            );
        case 'videoUpload':
             return (
                <div className="aspect-video">
                    <video controls src={module.fileUrl} className="w-full h-full rounded-lg bg-black">
                        Your browser does not support the video tag.
                    </video>
                </div>
            );
        case 'file':
            return (
                <Button asChild variant="outline">
                    <a href={module.fileUrl} target="_blank" rel="noopener noreferrer" download={module.fileName}>
                        <FileIcon className="mr-2 h-4 w-4" />
                        Download {module.fileName}
                    </a>
                </Button>
            );
        default:
            return null;
    }
  }


  if (loading) {
    return (
        <div className="space-y-6">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-48 w-full" />
            <div className="space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
            </div>
        </div>
    );
  }

  if (!course) {
    return (
      <div className="text-center">
        <p>Course not found or is not available.</p>
        <Button onClick={() => router.push('/courses')} className="mt-4">
            Back to Courses
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
        <Button variant="ghost" onClick={() => router.push('/courses')} className="mb-4">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to All Courses
        </Button>

        <Card className="overflow-hidden">
            {course.videoUrl && (
                <div className="aspect-video w-full bg-black">
                    <video controls src={course.videoUrl} className="w-full h-full object-contain">
                        Your browser does not support the video tag.
                    </video>
                </div>
            )}
            <CardHeader>
                <Badge variant={getLevelVariant(course.level)} className="capitalize w-fit mb-2">{course.level}</Badge>
                <CardTitle className="text-4xl font-bold font-headline">{course.title}</CardTitle>
                <CardDescription className="text-lg">{course.description}</CardDescription>
            </CardHeader>
            <CardContent>
                <h3 className="text-2xl font-semibold mb-4 border-t pt-6">Course Content</h3>
                <Accordion type="single" collapsible className="w-full">
                    {course.modules.map((module, index) => (
                        <AccordionItem value={`item-${index}`} key={index}>
                            <AccordionTrigger className="text-lg hover:no-underline">
                                <div className="flex items-center">
                                    {renderModuleIcon(module.type)}
                                    <span>{`Module ${index + 1}: ${module.title}`}</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-4 bg-muted/50 rounded-md">
                                {renderModuleContent(module)}
                            </AccordionContent>
                        </AccordionItem>
                    ))}
                </Accordion>
            </CardContent>
        </Card>
    </div>
  );
}
