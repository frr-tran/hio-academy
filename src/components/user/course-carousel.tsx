

'use client';

import { useState } from "react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { CourseWithProgress } from "@/firebase/courses"
import { Progress } from "../ui/progress";
import Link from "next/link";
import { slugify } from "@/lib/utils";
import { Button } from "../ui/button";
import { ArrowRight, FileQuestion, Calendar, Check, BookOpen, Award } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import Image from 'next/image';
import { StarIcon } from "../icons/star-icon";
import { useTranslation } from "@/hooks/use-translation";
import { CourseWithRequirements } from "@/app/(dashboard)/courses/page";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
  } from "@/components/ui/dialog";

const getTranslation = (field: string | { vi: string, en: string }, language: 'vi' | 'en') => {
    if (typeof field === 'string') return field;
    return field[language] || field.vi;
};

export function EnrolledCourseCard({ course }: { course: CourseWithProgress }) {
    const { language } = useTranslation();
    const getViTitle = (m: any) => typeof m.title === 'object' ? m.title.vi : m.title;

    // Use the pre-calculated lastViewedLessonSlug if it exists.
    // Otherwise, create a slug from the first module's Vietnamese title.
    const nextLessonSlug = course.lastViewedLessonSlug || (course.modules.length > 0 ? slugify(getViTitle(course.modules[0])) : '');
    
    const title = getTranslation(course.title, language);

    return (
        <Card className="h-full overflow-hidden flex flex-col group bg-white/50">
            <CardContent className="p-0 flex flex-col flex-grow">
                <Link href={nextLessonSlug ? `/courses/${course.id}/lessons/${nextLessonSlug}` : `/courses/${course.id}`} className="block">
                    <div className="relative aspect-video w-full overflow-hidden">
                        <Image
                            src={course.thumbnailUrl || `https://picsum.photos/seed/${course.id}/400/225`}
                            alt={title}
                            fill
                            className="object-cover group-hover:scale-105 transition-transform duration-300"
                            data-ai-hint="online course"
                        />
                         <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors" />
                    </div>
                </Link>
                <div className="p-4 flex flex-col flex-grow">
                    <h3 className="font-semibold text-base leading-snug group-hover:text-primary line-clamp-2">{title}</h3>
                    <div className="mt-auto pt-4">
                        <div className="flex justify-between items-center text-sm mb-1">
                            <p className="font-semibold">{course.progress.toFixed(0)}%</p>
                        </div>
                         <Progress value={course.progress} className="w-full h-2" />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

function RequirementDialog({ open, onOpenChange, course }: { open: boolean, onOpenChange: (open: boolean) => void, course: CourseWithRequirements }) {
    const { t } = useTranslation();

    const getRequirementText = (action: { type: string, config?: any }) => {
        switch (action.type) {
            case 'quiz':
                return "Hoàn thành bài kiểm tra";
            case 'book-appointment':
                return action.config?.appointmentTitle || "Hoàn thành buổi tư vấn";
            default:
                return "Hoàn thành yêu cầu";
        }
    };
    
    const getRequirementIcon = (actionType: string) => {
        switch (actionType) {
            case 'quiz':
                return <FileQuestion className="h-5 w-5 text-primary" />;
            case 'book-appointment':
                return <Calendar className="h-5 w-5 text-primary" />;
            default:
                return <Check className="h-5 w-5 text-primary" />;
        }
    };
    
    const beforeEnrollActions = course.enrollmentRequirements?.filter(req => req.triggerType === 'before-enroll').flatMap(req => req.actions) || [];
    const afterLearningActions = course.enrollmentRequirements?.filter(req => req.triggerType === 'after-learning').flatMap(req => req.actions) || [];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Lộ trình khóa học</DialogTitle>
                    <DialogDescription>Các bước cần thiết để hoàn thành khóa học và nhận chứng chỉ.</DialogDescription>
                </DialogHeader>
                <div className="py-4">
                    <ol className="relative border-s border-gray-200 dark:border-gray-700">
                        {beforeEnrollActions.length > 0 && (
                            <li className="mb-6 ms-8">
                                <span className="absolute -start-4 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 ring-4 ring-white dark:bg-gray-700 dark:ring-gray-900">
                                    <span className="font-bold text-sm">1</span>
                                </span>
                                <h3 className="mb-1 text-lg font-semibold text-gray-900 dark:text-white">Yêu cầu đăng ký</h3>
                                <div className="space-y-2 mt-2">
                                {beforeEnrollActions.map((req, index) => (
                                    <div key={`before-${index}`} className="flex items-center gap-2 text-sm p-2 rounded-md border bg-muted/50">
                                         {getRequirementIcon(req.type)}
                                        <span>{getRequirementText(req)}</span>
                                    </div>
                                ))}
                                </div>
                            </li>
                        )}
                        <li className="mb-6 ms-8">
                            <span className="absolute -start-4 flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 ring-4 ring-white dark:bg-blue-900 dark:ring-gray-900">
                                <BookOpen className="h-5 w-5 text-blue-600" />
                            </span>
                            <h3 className="font-semibold text-gray-900 dark:text-white">Bắt đầu học</h3>
                            <p className="text-sm text-muted-foreground">Hoàn thành tất cả các bài học trong khóa.</p>
                        </li>
                        {afterLearningActions.length > 0 && (
                            <li className="mb-6 ms-8">
                                <span className="absolute -start-4 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 ring-4 ring-white dark:bg-gray-700 dark:ring-gray-900">
                                    <span className="font-bold text-sm">{beforeEnrollActions.length > 0 ? 3 : 2}</span>
                                </span>
                                <h3 className="mb-1 text-lg font-semibold text-gray-900 dark:text-white">Yêu cầu để hoàn thành</h3>
                                <div className="space-y-2 mt-2">
                                {afterLearningActions.map((req, index) => (
                                     <div key={`after-${index}`} className="flex items-center gap-2 text-sm p-2 rounded-md border bg-muted/50">
                                         {getRequirementIcon(req.type)}
                                        <span>{getRequirementText(req)}</span>
                                    </div>
                                ))}
                                </div>
                            </li>
                        )}
                         <li className="ms-8">
                            <span className="absolute flex items-center justify-center w-8 h-8 bg-green-100 rounded-full -start-4 ring-4 ring-white dark:ring-gray-900 dark:bg-green-900">
                                <Award className="w-5 h-5 text-green-500" />
                            </span>
                            <h3 className="font-semibold text-gray-900 dark:text-white">Nhận chứng chỉ</h3>
                        </li>
                    </ol>
                </div>
            </DialogContent>
        </Dialog>
    )
}

export function DiscoveryCourseCard({ course, onEnroll, isEnrolling }: { course: CourseWithRequirements, onEnroll: (id: string) => void, isEnrolling: boolean }) {
    const { t, language } = useTranslation();
    const [isRequirementDialogOpen, setRequirementDialogOpen] = useState(false);

    const title = getTranslation(course.title, language);
    const description = getTranslation(course.description, language);

    return (
        <>
        <Card className="h-full flex flex-col overflow-hidden transition-all duration-200 hover:shadow-lg bg-white/50">
            <CardContent className="p-0 flex flex-col flex-grow">
                 <Link href={`/courses/${course.id}`} className="block group flex flex-col flex-grow">
                    <div className="relative aspect-video w-full overflow-hidden">
                        <Image
                            src={course.thumbnailUrl || `https://picsum.photos/seed/${course.id}/400/225`}
                            alt={title}
                            fill
                            className="object-cover group-hover:scale-105 transition-transform duration-300"
                            data-ai-hint="online course"
                        />
                    </div>
                    <div className="p-4 flex-grow space-y-1">
                        <h3 className="font-semibold text-base leading-snug group-hover:text-primary line-clamp-2">{title}</h3>
                        <div className="flex items-center gap-1">
                            <StarIcon className="w-4 h-4 text-yellow-400 fill-current" />
                            <span className="font-bold text-sm">{course.averageRating.toFixed(1)}</span>
                            <span className="text-xs text-muted-foreground">({course.ratingCount} {t('reviews')})</span>
                        </div>
                        <div
                            className="text-sm text-muted-foreground line-clamp-2 overflow-hidden prose dark:prose-invert max-w-none max-h-[60px]"
                            dangerouslySetInnerHTML={{ __html: description }}
                        />
                    </div>
                 </Link>
            </CardContent>
             <div className="p-4 pt-0">
                 <Button className="w-full" onClick={() => onEnroll(course.id)} disabled={isEnrolling}>
                    {isEnrolling ? t('enrolling') : (course.hasEnrollmentRequirements ? 'Yêu cầu để đăng ký' : t('enroll'))}
                </Button>
                {course.hasEnrollmentRequirements && (
                    <Button variant="link" className="w-full mt-1 text-xs" onClick={() => setRequirementDialogOpen(true)}>
                        Xem lộ trình
                    </Button>
                )}
            </div>
        </Card>
        {course.hasEnrollmentRequirements && (
            <RequirementDialog 
                open={isRequirementDialogOpen} 
                onOpenChange={setRequirementDialogOpen} 
                course={course}
            />
        )}
        </>
    )
}
