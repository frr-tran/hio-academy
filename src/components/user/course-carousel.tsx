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
import { ArrowRight, Star } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import { enrollInCourse } from "@/firebase/courses";
import Image from 'next/image';

type CourseWithRating = Course & { averageRating: number; ratingCount: number };

interface CourseCarouselProps {
    title: string;
    courses: (CourseWithProgress | CourseWithRating)[];
    type: 'enrolled' | 'discovery';
}

export function CourseCarousel({ title, courses, type }: CourseCarouselProps) {
    const { user } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const [enrolling, setEnrolling] = useState<string | null>(null);

    const handleEnroll = async (courseId: string) => {
        if (!user) {
            toast({ variant: "destructive", title: "Chưa đăng nhập", description: "Bạn phải đăng nhập để đăng ký." });
            return;
        }
        setEnrolling(courseId);
        try {
            await enrollInCourse(user.uid, courseId);
            toast({ title: "Đã đăng ký!", description: "Bạn đã đăng ký thành công vào khóa học." });
            router.push(`/courses/${courseId}`);
        } catch (error) {
            console.error("Đăng ký không thành công:", error);
            toast({ variant: "destructive", title: "Đăng ký không thành công", description: "Không thể đăng ký vào khóa học." });
        } finally {
            setEnrolling(null);
        }
    }


    if (courses.length === 0) {
        return null;
    }

    return (
        <div className="space-y-4">
            <h2 className="text-2xl font-bold">{title}</h2>
              {/* IMPORTANT: contain any accidental width growth */}
              <div className="relative w-full max-w-full overflow-hidden">
                <Carousel
                    opts={{
                        align: "start",
                        slidesToScroll: 1,
                    }}
                    className="w-full"
                >
                     {/* Use the padding pattern (-ml on the row, pl on each item) */}
                    <CarouselContent className="-ml-4">
                        {courses.map((course) => (
                            <CarouselItem 
                                key={course.id} 
                                className="
                                pl-4                  /* gutter that pairs with -ml-4 above   */
                                basis-full           /* 1 item per row on mobile              */
                                sm:basis-1/2         /* 2 cols on small screens               */
                                lg:basis-1/3         /* 3 cols on large                       */
                                xl:basis-1/4         /* 4 cols on xl                          */
                                shrink-0             /* don't let flex try to grow past 100%  */
                                min-w-0              /* prevent content from forcing overflow */
                                "
                            >
                                <div className="h-full">
                                    {type === 'enrolled' ? (
                                        <EnrolledCourseCard course={course as CourseWithProgress} />
                                    ) : (
                                        <DiscoveryCourseCard course={course as CourseWithRating} onEnroll={handleEnroll} isEnrolling={enrolling === course.id} />
                                    )}
                                </div>
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                    <CarouselPrevious className="hidden sm:flex" />
                    <CarouselNext className="hidden sm:flex" />
                </Carousel>
            </div>
        </div>
    )
}


export function EnrolledCourseCard({ course }: { course: CourseWithProgress }) {
    const nextLessonSlug = course.lastViewedLessonSlug || (course.modules.length > 0 ? slugify(course.modules[0].title) : '');

    return (
        <Card className="h-full overflow-hidden flex flex-col group bg-[rgba(255,255,255,0.8)] dark:bg-gray-900/80 border-white shadow-[0_-4px_10px_rgba(37,73,150,0.1)]">
            <CardContent className="p-0 flex flex-col flex-grow">
                <Link href={`/courses/${course.id}/lessons/${nextLessonSlug}`} className="block">
                    <div className="relative aspect-video w-full overflow-hidden">
                        <Image
                            src={course.thumbnailUrl || `https://picsum.photos/seed/${course.id}/400/225`}
                            alt={course.title}
                            fill
                            className="object-cover group-hover:scale-105 transition-transform duration-300 w-full h-full"
                            data-ai-hint="online course"
                        />
                        <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                            <div className="w-16 h-16 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center transition-transform group-hover:scale-110">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="black" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M8 5V19L19 12L8 5Z" fill="black"/>
                                </svg>
                            </div>
                        </div>
                    </div>
                </Link>
                <div className="p-4 flex flex-col flex-grow">
                    <h3 className="font-bold truncate text-lg mb-2 group-hover:text-primary">{course.title}</h3>
                    <div className="flex items-end justify-between mt-auto">
                        <div className="flex-1 pr-4">
                            <p className="text-xs font-normal text-[#666666] leading-[170%]">{course.progress.toFixed(0)}%</p>
                            <Progress value={course.progress} className="h-[3px] mt-1" />
                        </div>
                        <div className="flex items-center gap-1 text-yellow-500">
                            <Star className="w-4 h-4 fill-current" />
                            <span className="font-bold text-sm text-muted-foreground">{course.averageRating?.toFixed(1) ?? 'Mới'}</span>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

export function DiscoveryCourseCard({ course, onEnroll, isEnrolling }: { course: CourseWithRating, onEnroll: (id: string) => void, isEnrolling: boolean }) {
    return (
        <Card className="h-full flex flex-col overflow-hidden transition-all duration-200 hover:shadow-lg bg-[rgba(255,255,255,0.8)] dark:bg-gray-900/80 border-white shadow-[0_-4px_10px_rgba(37,73,150,0.1)]">
            <CardContent className="p-0 flex flex-col flex-grow">
                 <Link href={`/courses/${course.id}`} className="block group flex flex-col flex-grow">
                    <div className="relative aspect-video w-full overflow-hidden">
                        <Image
                            src={course.thumbnailUrl || `https://picsum.photos/seed/${course.id}/400/225`}
                            alt={course.title}
                            fill
                            className="object-cover group-hover:scale-105 transition-transform duration-300 w-full h-full"
                            data-ai-hint="online course"
                        />
                    </div>
                    <div className="p-4 space-y-1 flex-grow">
                        <h3 className="font-bold truncate group-hover:text-primary leading-tight">{course.title}</h3>
                        <p className="text-xs text-muted-foreground line-clamp-2" dangerouslySetInnerHTML={{ __html: course.description }} />
                    </div>
                    <div className="px-4 flex items-center gap-1 text-sm">
                        <span className="font-bold text-yellow-600">{course.averageRating.toFixed(1)}</span>
                        <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                        <span className="text-xs text-muted-foreground">({course.ratingCount})</span>
                    </div>
                 </Link>
            </CardContent>
             <div className="p-4">
                <Button className="w-full" size="sm" onClick={() => onEnroll(course.id)} disabled={isEnrolling}>
                    {isEnrolling ? "Đang đăng ký..." : "Đăng ký khóa học"}
                </Button>
            </div>
        </Card>
    )
}
