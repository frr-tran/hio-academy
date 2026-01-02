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
import { slugify, cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { ArrowRight, FileQuestion, Calendar, Check, BookOpen, Award, ExternalLink, PanelTopOpen } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import Image from 'next/image';
import { StarIcon } from "../icons/star-icon";
import { useTranslation } from "@/hooks/use-translation";
import { CourseWithRequirements } from "@/models/course";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { getAppointmentForCourse, Appointment, checkAppointmentStatus } from "@/firebase/appointments";
import { Badge } from "../ui/badge";
import { Loader2 } from "lucide-react";
import { Popup, getPopupById } from "@/firebase/popups";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { initializeFirebase } from "@/firebase";
import { ScrollArea } from "../ui/scroll-area";
import { AppointmentSetting, getAllAppointmentSettings } from "@/firebase/appointment-settings";
import { SubmissionTemplate, getAllSubmissionTemplates, getSubmissionStatus } from "@/firebase/submissions";
import { findNextPendingAction } from "@/lib/course-flow-utils";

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
                            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-300"
                            data-ai-hint="online course"
                            priority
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
    const { t, language } = useTranslation();
    const { user } = useAuth();
    const router = useRouter();
    const [actionStatuses, setActionStatuses] = useState<ActionWithStatus[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [availableAppointmentSettings, setAvailableAppointmentSettings] = useState<AppointmentSetting[]>([]);
    const [availableSubmissionTemplates, setAvailableSubmissionTemplates] = useState<SubmissionTemplate[]>([]);


    useEffect(() => {
        if (!open) return;
        
        const fetchStatuses = async () => {
            setIsLoading(true);
            const { firestore } = initializeFirebase();
            const flowSubmissionRef = user ? doc(firestore, `courses/${course.id}/flowSubmissions/${user.uid}`) : null;
            const flowSubmissionSnap = flowSubmissionRef ? await getDoc(flowSubmissionRef) : null;
            const flowSubmissionData = flowSubmissionSnap?.data();

            // Fetch appointment settings and submission templates
            const [settings, templates] = await Promise.all([
                getAllAppointmentSettings(),
                getAllSubmissionTemplates(),
            ]);
            setAvailableAppointmentSettings(settings);
            setAvailableSubmissionTemplates(templates);

            const allActions = course.enrollmentRequirements?.flatMap(req => req.actions.map(action => ({ ...action, triggerType: req.triggerType }))) || [];

            const statuses = await Promise.all(allActions.map(async (action): Promise<ActionWithStatus> => {
                let status: ActionWithStatus['status'] = 'not-started';
                let link = '#';

                if (user) {
                     if (action.type === 'book-appointment' && action.config?.appointmentSettingId) {
                        const appointment = await getAppointmentForCourse(user.uid, course.id, action.triggerType, action.config.appointmentSettingId);
                        if (appointment) {
                            if (appointment.callStatus === 'passed') {
                                status = 'passed';
                            } else {
                                status = appointment.status; // 'pending' or 'approved'
                            }
                        }
                        link = `/appointment/book?courseId=${course.id}&triggerType=${action.triggerType}&appointmentSettingId=${action.config.appointmentSettingId}`;
                    } else if (action.type === 'submit-work' && action.config?.submissionTemplateId) {
                        const submissionStatus = await getSubmissionStatus(user.uid, course.id, action.config.submissionTemplateId);
                         if (submissionStatus === 'approved' || submissionStatus === 'auto-passed') {
                            status = 'passed';
                        } else if (submissionStatus) {
                            status = 'pending-approval';
                        }
                        link = `/submission?courseId=${course.id}&templateId=${action.config.submissionTemplateId}&triggerType=${action.triggerType}`;
                    } else if (action.type === 'popup-display' && action.config?.popupId) {
                         const actionIdentifier = `${action.triggerType}_popup-display_${action.config.popupId}`;
                        if (flowSubmissionData && flowSubmissionData[actionIdentifier] === 'passed') {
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
            case 'book-appointment':
                return t('req_dialog_complete_consultation');
            case 'submit-work': 
                return t('req_dialog_complete_submission');
            case 'popup-display': 
                return t('req_dialog_view_popup');
            default: 
                return t('req_dialog_complete_requirement');
        }
    };

    const getActionName = (action: { type: string, config?: any }) => {
        if (action.type === 'book-appointment' && action.config?.appointmentSettingId) {
            const setting = availableAppointmentSettings.find(s => s.id === action.config.appointmentSettingId);
            return setting ? getTranslation(setting.name, language) : '';
        }
        if (action.type === 'submit-work' && action.config?.submissionTemplateId) {
            const template = availableSubmissionTemplates.find(t => t.id === action.config.submissionTemplateId);
            return template ? getTranslation(template.title, language) : '';
        }
        return '';
    };
    
    const getRequirementIcon = (actionType: string) => {
        switch (actionType) {
            case 'book-appointment':
                return <Calendar className="h-5 w-5 text-primary" />;
            case 'submit-work':
                 return <FileQuestion className="h-5 w-5 text-primary" />;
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
    let pendingActionFound = false;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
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
                                {beforeEnrollActions.map((req, index) => {
                                    const isCompleted = ['passed', 'approved', 'auto-passed'].includes(req.status || '');
                                    const isClickable = !pendingActionFound && !isCompleted;
                                    if (!isCompleted) {
                                        pendingActionFound = true;
                                    }
                                    return (
                                        <div key={`before-${index}`} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-sm p-2 rounded-md border bg-muted/50">
                                            <div className="flex items-center gap-2">
                                                {getRequirementIcon(req.type)}
                                                <div className="flex flex-col">
                                                    <span>{getRequirementText(req)}</span>
                                                    <span className="text-xs text-muted-foreground font-semibold">{getActionName(req)}</span>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 self-end sm:self-center flex-shrink-0">
                                                {getStatusBadge(req.status)}
                                                <Button size="icon" variant="ghost" onClick={() => router.push(req.link)} disabled={!isClickable}>
                                                    <ExternalLink className={cn("h-4 w-4", !isClickable && "text-muted-foreground/50")} />
                                                </Button>
                                            </div>
                                        </div>
                                    )
                                })}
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
                                {afterLearningActions.map((req, index) => {
                                     const isCompleted = ['passed', 'approved', 'auto-passed'].includes(req.status || '');
                                     const isClickable = !pendingActionFound && !isCompleted;
                                     if (!isCompleted) {
                                         pendingActionFound = true;
                                     }
                                     return (
                                     <div key={`after-${index}`} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-sm p-2 rounded-md border bg-muted/50">
                                        <div className="flex items-center gap-2">
                                            {getRequirementIcon(req.type)}
                                            <div className="flex flex-col">
                                                <span>{getRequirementText(req)}</span>
                                                <span className="text-xs text-muted-foreground font-semibold">{getActionName(req)}</span>
                                            </div>
                                        </div>
                                         <div className="flex items-center gap-2 self-end sm:self-center flex-shrink-0">
                                            {getStatusBadge(req.status)}
                                            <Button size="icon" variant="ghost" onClick={() => router.push(req.link)} disabled={!isClickable}>
                                                <ExternalLink className={cn("h-4 w-4", !isClickable && "text-muted-foreground/50")} />
                                            </Button>
                                         </div>
                                    </div>
                                )})}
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
                                {afterCertificationActions.map((req, index) => {
                                     const isCompleted = ['passed', 'approved', 'auto-passed'].includes(req.status || '');
                                     const isClickable = !pendingActionFound && !isCompleted;
                                     if (!isCompleted) {
                                         pendingActionFound = true;
                                     }
                                     return (
                                     <div key={`after-cert-${index}`} className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-sm p-2 rounded-md border bg-muted/50">
                                        <div className="flex items-center gap-2">
                                            {getRequirementIcon(req.type)}
                                            <div className="flex flex-col">
                                                <span>{getRequirementText(req)}</span>
                                                <span className="text-xs text-muted-foreground font-semibold">{getActionName(req)}</span>
                                            </div>
                                        </div>
                                         <div className="flex items-center gap-2 self-end sm:self-center flex-shrink-0">
                                            {getStatusBadge(req.status)}
                                             <Button size="icon" variant="ghost" onClick={() => router.push(req.link)} disabled={!isClickable}>
                                                <ExternalLink className={cn("h-4 w-4", !isClickable && "text-muted-foreground/50")} />
                                             </Button>
                                         </div>
                                    </div>
                                )})}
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
    onConfirm,
    courseId
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    popup: Popup | null;
    onConfirm: () => void;
    courseId?: string | null;
}) {
    const { t, language } = useTranslation();
    const { user } = useAuth();
    const router = useRouter();

    const handleConfirm = async () => {
        if (!user || !courseId) {
            onConfirm();
            return;
        }

        const { firestore } = initializeFirebase();
        const flowSubmissionRef = doc(firestore, `courses/${courseId}/flowSubmissions/${user.uid}`);
        
        try {
            const flowSubmissionSnap = await getDoc(flowSubmissionRef);
            if(flowSubmissionSnap.exists()) {
                // Logic to update the popup action status can be added here if needed
            }
        } catch (error) {
            console.error("Error confirming popup:", error);
        }
        
        onConfirm();
    };
    
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{getTranslation(popup?.title || '', language)}</DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-[60vh] pr-4">
                    <div className="prose dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: getTranslation(popup?.content || '', language) }} />
                </ScrollArea>
                <DialogFooter>
                    <Button onClick={handleConfirm}>{t('close')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function DiscoveryCourseCard({ course, onEnroll, isEnrolling }: { course: CourseWithRequirements, onEnroll: (id: string, nextAction?: any) => void, isEnrolling: boolean }) {
    const { t, language } = useTranslation();
    const { user } = useAuth();
    const [isRequirementDialogOpen, setRequirementDialogOpen] = useState(false);
    
    const title = getTranslation(course.title, language);
    const description = getTranslation(course.description, language);
    
    const handleEnrollClick = async () => {
        const nextAction = await findNextPendingAction(user?.uid || null, course);
        onEnroll(course.id, nextAction);
    };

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
                            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                            className="object-cover group-hover:scale-105 transition-transform duration-300"
                            data-ai-hint="online course"
                            priority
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
                {course.hasEnrollmentRequirements && (
                    <Button variant="link" className="w-full text-xs" onClick={() => setRequirementDialogOpen(true)}>
                        {t('view_requirements')}
                    </Button>
                )}
                 <Button className="w-full" onClick={handleEnrollClick} disabled={isEnrolling}>
                    {isEnrolling && <Loader2 className="animate-spin" />}
                    {course.hasEnrollmentRequirements ? t('complete_requirements') : t('enroll')}
                </Button>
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
