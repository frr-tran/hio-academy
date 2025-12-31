'use client';
import { CourseWithRequirements } from '@/models/course';
import { getSubmissionStatus } from '@/firebase/submissions';
import { checkAppointmentStatus } from '@/firebase/appointments';
import { doc, getDoc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';

export async function findNextPendingAction(userId: string, course: CourseWithRequirements): Promise<{ type: string, config?: any, triggerType: string } | null> {
    if (!course.enrollmentRequirements || course.enrollmentRequirements.length === 0) {
        return null;
    }

    const { firestore } = initializeFirebase();
    const flowSubmissionRef = doc(firestore, `courses/${course.id}/flowSubmissions/${userId}`);
    let flowSubmissionData = null;
    try {
        const flowSubmissionSnap = await getDoc(flowSubmissionRef);
        if (flowSubmissionSnap.exists()) {
            flowSubmissionData = flowSubmissionSnap.data();
        }
    } catch (e) {
        // May fail due to permissions before a document exists, which is okay.
    }


    const beforeEnrollTrigger = course.enrollmentRequirements.find(req => req.triggerType === 'before-enroll');
    if (!beforeEnrollTrigger) return null;

    for (const action of beforeEnrollTrigger.actions) {
        let isCompleted = false;

        // Check status from flowSubmission document first
        const actionStatusInDoc = flowSubmissionData?.triggerGroups
            ?.find((g: any) => g.triggerType === 'before-enroll')
            ?.actions?.find((a: any) => a.config?.submissionTemplateId === action.config?.submissionTemplateId || a.config?.appointmentSettingId === action.config?.appointmentSettingId)
            ?.status;

        if (actionStatusInDoc === 'passed' || actionStatusInDoc === 'approved' || actionStatusInDoc === 'auto-passed') {
            isCompleted = true;
        } else {
            // If not marked as passed in the submission doc, check the source of truth
            if (action.type === 'book-appointment' && action.config?.appointmentSettingId) {
                const status = await checkAppointmentStatus(userId, course.id, 'before-enroll', action.config.appointmentSettingId);
                isCompleted = status === 'passed';
            } else if (action.type === 'submit-work' && action.config?.submissionTemplateId) {
                const submission = await getSubmissionStatus(userId, course.id, action.config.submissionTemplateId);
                isCompleted = submission?.status === 'approved';
            }
        }
        
        if (!isCompleted) {
            return { ...action, triggerType: 'before-enroll' }; // This is the next pending action
        }
    }
    return null; // All before-enroll actions are completed
}
