

'use client';

import { useState, useEffect } from "react";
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
import { ArrowRight, FileQuestion, Calendar, Check, BookOpen, Award, ExternalLink, PanelTopOpen } from "lucide-react";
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
    DialogFooter,
} from "@/components/ui/dialog";
import { getSubmissionStatus, QuizSubmission } from "@/firebase/submissions";
import { getAppointmentForCourse, Appointment } from "@/firebase/appointments";
import { Badge } from "../ui/badge";
import { Loader2 } from "lucide-react";
import { checkAndEnrollUserAfterSubmission } from "@/firebase/quizzes";
import { Popup, getPopupById } from "@/firebase/popups";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { initializeFirebase } from "@/firebase";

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

type ActionWithStatus = {
    type: string;
    config?: any;
    status: 'pending' | 'approved' | 'rejected' | 'pending-approval' | 'auto-passed' | 'not-started' | 'passed' | 'failed' | null;
    link: string;
    triggerType: string;
};

function RequirementDialog({ open, onOpenChange, course }: { open: boolean, onOpenChange: (open: boolean) => void, course: CourseWithRequirements }) {
    const { t } = useTranslation();
    const { user } = useAuth();
    const router = useRouter();
    const [actionStatuses, setActionStatuses] = useState<ActionWithStatus[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (!open) return;
        
        const fetchStatuses = async () => {
            setIsLoading(true);
            const { firestore } = initializeFirebase();
            const flowSubmissionRef = user ? doc(firestore, `courses/${course.id}/flowSubmissions/${user.uid}`) : null;
            const flowSubmissionSnap = flowSubmissionRef ? await getDoc(flowSubmissionRef) : null;
            const flowSubmissionData = flowSubmissionSnap?.data();

            const allActions = course.enrollmentRequirements?.flatMap(req => req.actions.map(action => ({ ...action, triggerType: req.triggerType }))) || [];
            
            const statuses = await Promise.all(allActions.map(async (action): Promise<ActionWithStatus> => {
                let status: ActionWithStatus['status'] = 'not-started';
                let link = '#';

                if (user) {
                    if (action.type === 'quiz' && action.config?.quizId) {
                        status = await getSubmissionStatus(user.uid, action.config.quizId);
                        link = `/quiz/${action.config.quizId}?courseId=${course.id}`;
                    } else if (action.type === 'book-appointment') {
                        const appointment = await getAppointmentForCourse(user.uid, course.id);
                        if (appointment) {
                            status = appointment.callStatus || appointment.status; 
                        }
                        link = `/appointment/book?courseId=${course.id}`;
                    } else if (action.type === 'popup-display' && action.config?.popupId) {
                        if (flowSubmissionData?.popupAction === 'passed') {
                            status = 'passed';
                        }
                        link = `/courses/${course.id}?showPopup=${action.config.popupId}`;
                    }
                }
                
                return { ...action, status, link };
            }));

            setActionStatuses(statuses);
            setIsLoading(false);
        };

        fetchStatuses();

    }, [open, user, course]);

    const getRequirementText = (action: { type: string, config?: any }) => {
        switch (action.type) {
            case 'quiz':
                return t('req_dialog_complete_quiz');
            case 'book-appointment':
                return action.config?.appointmentTitle || t('req_dialog_complete_consultation');
            case 'popup-display':
                return t('req_dialog_view_popup');
            default:
                return t('req_dialog_complete_requirement');
        }
    };
    
    const getRequirementIcon = (actionType: string) => {
        switch (actionType) {
            case 'quiz':
                return <FileQuestion className="h-5 w-5 text-primary" />;
            case 'book-appointment':
                return <Calendar className="h-5 w-5 text-primary" />;
            case 'popup-display':
                return <PanelTopOpen className="h-5 w-5 text-primary" />;
            default:
                return <Check className="h-5 w-5 text-primary" />;
        }
    };
    
    const getStatusBadge = (status: ActionWithStatus['status']) => {
        if (!status || status === 'not-started') {
            return <Badge variant="outline">{t('req_dialog_status_not_started')}</Badge>;
        }
        switch(status) {
            case 'pending-approval':
                 return <Badge variant="secondary">{t('req_dialog_status_pending')}</Badge>;
            case 'pending':
                 return <Badge variant="secondary">{t('req_dialog_status_pending')}</Badge>;
            case 'approved':
                 return <Badge className="bg-blue-500 hover:bg-blue-600">{t('req_dialog_status_confirmed')}</Badge>;
            case 'auto-passed':
            case 'passed':
                return <Badge>{t('req_dialog_status_passed')}</Badge>;
            case 'rejected':
            case 'failed':
                return <Badge variant="destructive">{t('req_dialog_status_failed')}</Badge>;
            default:
                return <Badge variant="outline">{status}</Badge>;
        }
    };

    const beforeEnrollActions = actionStatuses.filter(req => req.triggerType === 'before-enroll');
    const afterLearningActions = actionStatuses.filter(req => req.triggerType === 'after-learning');
    const afterCertificationActions = actionStatuses.filter(req => req.triggerType === 'after-certification');

    let stepCounter = 1;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('req_dialog_title')}</DialogTitle>
                    <DialogDescription>{t('req_dialog_description')}</DialogDescription>
                </DialogHeader>
                <div className="py-4">
                    {isLoading ? (
                         <div className="flex justify-center items-center h-48">
                            <Loader2 className="h-8 w-8 animate-spin" />
                        </div>
                    ) : (
                    <ol className="relative border-s border-gray-200 dark:border-gray-700">
                        {beforeEnrollActions.length > 0 && (
                            <li className="mb-6 ms-8">
                                <span className="absolute -start-4 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 ring-4 ring-white dark:bg-gray-700 dark:ring-gray-900">
                                    <span className="font-bold text-sm">{stepCounter++}</span>
                                </span>
                                <h3 className="mb-1 text-lg font-semibold text-gray-900 dark:text-white">{t('req_dialog_step_enroll')}</h3>
                                <div className="space-y-2 mt-2">
                                {beforeEnrollActions.map((req, index) => (
                                    <div key={`before-${index}`} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-sm p-2 rounded-md border bg-muted/50">
                                         <div className="flex items-center gap-2">
                                            {getRequirementIcon(req.type)}
                                            <span>{getRequirementText(req)}</span>
                                         </div>
                                         <div className="flex items-center gap-2">
                                            {getStatusBadge(req.status)}
                                            <Button size="icon" variant="ghost" onClick={() => router.push(req.link)}>
                                                <ExternalLink className="h-4 w-4" />
                                            </Button>
                                         </div>
                                    </div>
                                ))}
                                </div>
                            </li>
                        )}
                        <li className="mb-6 ms-8">
                            <span className="absolute -start-4 flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 ring-4 ring-white dark:bg-blue-900 dark:ring-gray-900">
                                <BookOpen className="h-5 w-5 text-blue-600" />
                            </span>
                            <h3 className="font-semibold text-gray-900 dark:text-white">{t('req_dialog_step_start_learning')}</h3>
                            <p className="text-sm text-muted-foreground">{t('req_dialog_step_start_learning_desc')}</p>
                        </li>
                        {afterLearningActions.length > 0 && (
                            <li className="mb-6 ms-8">
                                <span className="absolute -start-4 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 ring-4 ring-white dark:bg-gray-700 dark:ring-gray-900">
                                     <span className="font-bold text-sm">{stepCounter++}</span>
                                </span>
                                <h3 className="mb-1 text-lg font-semibold text-gray-900 dark:text-white">{t('req_dialog_step_complete')}</h3>
                                <div className="space-y-2 mt-2">
                                {afterLearningActions.map((req, index) => (
                                     <div key={`after-${index}`} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-sm p-2 rounded-md border bg-muted/50">
                                        <div className="flex items-center gap-2">
                                            {getRequirementIcon(req.type)}
                                            <span>{getRequirementText(req)}</span>
                                        </div>
                                         <div className="flex items-center gap-2">
                                            {getStatusBadge(req.status)}
                                            <Button size="icon" variant="ghost" onClick={() => router.push(req.link)}>
                                                <ExternalLink className="h-4 w-4" />
                                            </Button>
                                         </div>
                                    </div>
                                ))}
                                </div>
                            </li>
                        )}
                         <li className="mb-6 ms-8">
                            <span className="absolute flex items-center justify-center w-8 h-8 bg-green-100 rounded-full -start-4 ring-4 ring-white dark:ring-gray-900 dark:bg-green-900">
                                <Award className="w-5 h-5 text-green-500" />
                            </span>
                            <h3 className="font-semibold text-gray-900 dark:text-white">{t('req_dialog_step_get_cert')}</h3>
                        </li>
                        {afterCertificationActions.length > 0 && (
                             <li className="ms-8">
                                <span className="absolute -start-4 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 ring-4 ring-white dark:bg-gray-700 dark:ring-gray-900">
                                    <span className="font-bold text-sm">{stepCounter++}</span>
                                </span>
                                <h3 className="mb-1 text-lg font-semibold text-gray-900 dark:text-white">{t('req_dialog_step_after_cert')}</h3>
                                <div className="space-y-2 mt-2">
                                {afterCertificationActions.map((req, index) => (
                                     <div key={`after-cert-${index}`} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-sm p-2 rounded-md border bg-muted/50">
                                        <div className="flex items-center gap-2">
                                            {getRequirementIcon(req.type)}
                                            <span>{getRequirementText(req)}</span>
                                        </div>
                                         <div className="flex items-center gap-2">
                                            {getStatusBadge(req.status)}
                                             <Button size="icon" variant="ghost" onClick={() => router.push(req.link)}>
                                                <ExternalLink className="h-4 w-4" />
                                            </Button>
                                         </div>
                                    </div>
                                ))}
                                </div>
                            </li>
                        )}
                    </ol>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    )
}

export function PopupDisplayDialog({
    open,
    onOpenChange,
    popup,
    onConfirm
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    popup: Popup | null;
    onConfirm: () => void;
}) {
    const { t, language } = useTranslation();
    const { user } = useAuth(); // Get user
    const { toast } = useToast();

    const handleConfirm = async () => {
        if (!user || !popup) {
            onConfirm();
            return;
        }

        // Logic to update flowSubmissions
        const { firestore } = initializeFirebase();
        // The document ID is the user's UID for course-specific flow submissions
        const flowSubmissionRef = doc(firestore, `courses/${popupCourseContext}/flowSubmissions/${user.uid}`);
        
        try {
            await setDoc(flowSubmissionRef, { popupAction: 'passed', userId: user.uid }, { merge: true });
            onConfirm();
        } catch (error) {
            console.error("Error marking popup as passed:", error);
            toast({
                variant: "destructive",
                title: "Error",
                description: "Could not save your action. Please try again.",
            });
        }
    };
    
    // Find the course ID from the URL to use in the firestore path
    const pathSegments = typeof window !== 'undefined' ? window.location.pathname.split('/') : [];
    const courseIdIndex = pathSegments.indexOf('courses') + 1;
    const popupCourseContext = pathSegments[courseIdIndex];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{getTranslation(popup?.title || '', language)}</DialogTitle>
                </DialogHeader>
                {popup?.contentType === 'html' ? (
                    <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: getTranslation(popup?.content || '', language) }} />
                ) : (
                    <p className="whitespace-pre-wrap">{getTranslation(popup?.content || '', language)}</p>
                )}
                <DialogFooter>
                    <Button onClick={handleConfirm}>{t('close')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function DiscoveryCourseCard({ course, onEnroll, isEnrolling }: { course: CourseWithRequirements, onEnroll: (id: string, nextAction?: any) => void, isEnrolling: boolean }) {
    const { t, language } = useTranslation();
    const router = useRouter();
    const { user } = useAuth();
    const [isRequirementDialogOpen, setRequirementDialogOpen] = useState(false);
    const [isPopupOpen, setIsPopupOpen] = useState(false);
    const [activePopup, setActivePopup] = useState<Popup | null>(null);
    const [nextActionInfo, setNextActionInfo] = useState<{type: string, text: string, icon: React.ReactNode} | null>(null);
    const [isChecking, setIsChecking] = useState(false);

    const title = getTranslation(course.title, language);
    const description = getTranslation(course.description, language);
    
    const hasRequirements = !!course.courseFlowId;

    useEffect(() => {
        const checkInitialAction = async () => {
            if (!user || !hasRequirements) return;
            setIsChecking(true);
            try {
                const result = await checkAndEnrollUserAfterSubmission(user.uid, course.id);
                if (result.status === 'pending' && result.nextAction) {
                    const { type } = result.nextAction;
                    if (type === 'quiz') setNextActionInfo({ type, text: t('start_final_quiz'), icon: <FileQuestion /> });
                    else if (type === 'book-appointment') setNextActionInfo({ type, text: t('appointment_book_title'), icon: <Calendar /> });
                    else if (type === 'popup-display') setNextActionInfo({ type, text: t('req_dialog_view_popup'), icon: <PanelTopOpen /> });
                    else setNextActionInfo(null);
                } else {
                    setNextActionInfo(null);
                }
            } catch (error) {
                console.error("Error checking initial action:", error);
                setNextActionInfo(null);
            } finally {
                setIsChecking(false);
            }
        };

        checkInitialAction();
    }, [user, course, hasRequirements, t]);


    const handleConfirmPopup = async () => {
        if (!user || !activePopup) return;
        
        const { firestore } = initializeFirebase();
        const flowSubmissionRef = doc(firestore, `courses/${course.id}/flowSubmissions/${user.uid}`);
        
        try {
            // Mark the popup as 'passed' in the user's flow submission
            await setDoc(flowSubmissionRef, { popupAction: 'passed', userId: user.uid }, { merge: true });
            
            setIsPopupOpen(false);
            setActivePopup(null);
            
            // After confirming, re-trigger the enroll/next-action check.
            handleEnrollClick();

        } catch (error) {
            console.error("Error marking popup as passed:", error);
        }
    };

    const handleEnrollClick = async () => {
        if (!user) {
            router.push('/login');
            return;
        }

        const result = await checkAndEnrollUserAfterSubmission(user.uid, course.id);

        if (result.status === 'enrolled') {
            onEnroll(course.id);
            return;
        }

        if (result.status === 'pending' && result.nextAction) {
            const { type, config } = result.nextAction;

            if (type === 'popup-display' && config?.popupId) {
                const popupData = await getPopupById(config.popupId);
                setActivePopup(popupData || null);
                setIsPopupOpen(true);
            } else {
                onEnroll(course.id, result.nextAction);
            }
        } else {
            // Fallback for direct enrollment if no flow or no pending actions
            onEnroll(course.id);
        }
    };

    const renderEnrollButton = () => {
        if (isEnrolling || isChecking) {
            return (
                <Button className="w-full" disabled>
                    <Loader2 className="animate-spin" />
                </Button>
            );
        }
        if (hasRequirements && nextActionInfo) {
            return (
                <Button className="w-full" onClick={handleEnrollClick}>
                    {nextActionInfo?.icon}
                    {nextActionInfo?.text || t('complete_requirements')}
                </Button>
            );
        }
        return (
            <Button className="w-full" onClick={handleEnrollClick}>
                {t('enroll')}
            </Button>
        );
    }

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
             <div className="p-4 pt-0 flex flex-col gap-1">
                {hasRequirements && (
                    <Button variant="link" className="w-full text-xs" onClick={() => setRequirementDialogOpen(true)}>
                        {t('view_requirements')}
                    </Button>
                )}
                 {renderEnrollButton()}
            </div>
        </Card>
        {hasRequirements && (
            <RequirementDialog 
                open={isRequirementDialogOpen} 
                onOpenChange={setRequirementDialogOpen} 
                course={course}
            />
        )}
        <PopupDisplayDialog 
            open={isPopupOpen}
            onOpenChange={setIsPopupOpen}
            popup={activePopup}
            onConfirm={handleConfirmPopup}
        />
        </>
    )
}
