
'use client';

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel"
import { Card, CardContent } from "@/components/ui/card"
import { CourseWithProgress, Course } from "@/firebase/courses"
import { Progress } from "../ui/progress";
import Link from "next/link";
import { slugify } from "@/lib/utils";
import { Button } from "../ui/button";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import { enrollInCourse } from "@/firebase/courses";
import Image from 'next/image';
import { StarIcon } from "../icons/star-icon";
import { useTranslation } from "@/hooks/use-translation";

type CourseWithRating = Course & { averageRating: number; ratingCount: number };

interface CourseCarouselProps {
    title: string;
    courses: (CourseWithProgress | CourseWithRating)[];
    type: 'enrolled' | 'discovery';
}

const getTranslation = (field: string | { vi: string, en: string }, language: 'vi' | 'en') => {
    if (typeof field === 'string') return field;
    return field[language] || field.vi;
  };

export function EnrolledCourseCard({ course }: { course: CourseWithProgress }) {
    const { language } = useTranslation();
    const firstModuleTitle = course.modules.length > 0 ? getTranslation(course.modules[0].title, language) : '';
    const nextLessonSlug = course.lastViewedLessonSlug || (course.modules.length > 0 ? slugify(firstModuleTitle) : '');
    const title = getTranslation(course.title, language);

    return (
        <Card className="h-full overflow-hidden flex flex-col group bg-[rgba(255,255,255,0.5)] dark:bg-gray-900/80 border border-white shadow-tab-shadow">
            <CardContent className="p-0 flex flex-col flex-grow">
                <Link href={`/courses/${course.id}/lessons/${nextLessonSlug}`} className="block">
                    <div className="relative aspect-video w-full overflow-hidden">
                        <Image
                            src={course.thumbnailUrl || `https://picsum.photos/seed/${course.id}/400/225`}
                            alt={title}
                            fill
                            className="object-cover group-hover:scale-105 transition-transform duration-300 w-full h-full"
                            data-ai-hint="online course"
                        />
                        <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                            <div className="w-[50px] h-[50px] rounded-full bg-white/30 backdrop-blur-sm flex items-center justify-center transition-transform group-hover:scale-110">
                                <svg width="50" height="50" viewBox="0 0 50 50" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M25 49C38.2548 49 49 38.2548 49 25C49 11.7452 38.2548 1 25 1C11.7452 1 1 11.7452 1 25C1 38.2548 11.7452 49 25 49Z" stroke="white" strokeWidth="2"/>
                                    <path d="M21 16V34L34 25L21 16Z" fill="white"/>
                                </svg>
                            </div>
                        </div>
                    </div>
                </Link>
                <div className="p-4 flex flex-col flex-grow">
                    <h3 className="font-normal text-sm leading-snug mb-2 group-hover:text-primary line-clamp-2">{title}</h3>
                    <div className="mt-auto">
                        <div className="flex items-end justify-between">
                            <p className="text-xs font-normal text-[#666666] leading-[170%]">{course.progress.toFixed(0)}%</p>
                            <div className="flex items-center gap-1">
                                <StarIcon />
                                <span className="font-bold text-[10px] leading-[170%] text-foreground">{course.averageRating?.toFixed(1) ?? 'Mới'}</span>
                            </div>
                        </div>
                         <Progress value={course.progress} className="mt-2 w-full" />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

export function DiscoveryCourseCard({ course, onEnroll, isEnrolling }: { course: CourseWithRating, onEnroll: (id: string) => void, isEnrolling: boolean }) {
    const { t, language } = useTranslation();
    const title = getTranslation(course.title, language);
    const description = getTranslation(course.description, language);

    return (
        <Card className="h-full flex flex-col overflow-hidden transition-all duration-200 hover:shadow-lg bg-[rgba(255,255,255,0.5)] dark:bg-gray-900/80 border border-white shadow-tab-shadow">
            <CardContent className="p-0 flex flex-col flex-grow">
                 <Link href={`/courses/${course.id}`} className="block group flex flex-col flex-grow">
                    <div className="relative aspect-video w-full overflow-hidden">
                        <Image
                            src={course.thumbnailUrl || `https://picsum.photos/seed/${course.id}/400/225`}
                            alt={title}
                            fill
                            className="object-cover group-hover:scale-105 transition-transform duration-300 w-full h-full"
                            data-ai-hint="online course"
                        />
                    </div>
                    <div className="p-4 flex-grow">
                        <h3 className="font-normal text-sm leading-snug group-hover:text-primary line-clamp-2 mb-2">{title}</h3>
                        <div
                            className="text-xs text-muted-foreground line-clamp-2 prose dark:prose-invert max-w-none"
                            dangerouslySetInnerHTML={{ __html: description }}
                        />
                    </div>
                    <div className="px-4 pb-4 flex items-center gap-1">
                        <StarIcon />
                        <span className="font-bold text-[10px] leading-[170%] text-foreground">{course.averageRating.toFixed(1)}</span>
                        <span className="text-xs text-muted-foreground">({course.ratingCount})</span>
                    </div>
                 </Link>
            </CardContent>
             <div className="p-4 pt-0">
                <Button className="w-full" size="sm" onClick={() => onEnroll(course.id)} disabled={isEnrolling}>
                    {isEnrolling ? t('enrolling') : t('enroll_in_course')}
                </Button>
            </div>
        </Card>
    )
}
