
'use client';
import {
    getFirestore,
    collection,
    addDoc,
    serverTimestamp,
    Firestore,
    getDocs,
    query,
    orderBy,
    doc,
    deleteDoc,
    updateDoc,
    Timestamp,
    getDoc,
    where,
    setDoc,
    collectionGroup,
    writeBatch
} from 'firebase/firestore';
import { getStorage, ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { initializeFirebase } from '@/firebase';
import { errorEmitter } from './error-emitter';
import { FirestorePermissionError } from './errors';
import { getFunctions, httpsCallable } from 'firebase/functions';

let db: Firestore;
let functions: any;

function ensureFirebaseInitialized() {
    if (!db) {
        const services = initializeFirebase();
        db = services.firestore;
        functions = getFunctions(services.firebaseApp, 'us-central1');
    }
}

// --- SubmissionTemplate ---

export interface SubmissionTemplateFieldOption {
    id: string;
    text: string | { vi: string, en: string };
}

export interface EvaluationCriteria {
    type: 'text' | 'radio';
    criteria?: string | { vi: string; en: string };
    options?: SubmissionTemplateFieldOption[];
}

export interface SubmissionTemplateField {
    id: string;
    label: string | { vi: string, en: string };
    type: 'text' | 'textarea' | 'file' | 'date' | 'tel' | 'email' | 'radio';
    required: boolean;
    options?: SubmissionTemplateFieldOption[];
    note?: string | { vi: string; en: string };
    evaluation?: EvaluationCriteria;
}

export interface SubmissionTemplateFieldGroup {
    id: string;
    title: string | { vi: string, en: string };
    fields: SubmissionTemplateField[];
    summary?: SubmissionTemplateField;
}

export interface SubmissionTemplate {
    id: string;
    title: string | { vi: string, en: string };
    description: string | { vi: string, en: string };
    type: 'normal' | 'evaluation';
    fields?: SubmissionTemplateField[];
    fieldGroups?: SubmissionTemplateFieldGroup[];
    approvalType: 'manual' | 'auto';
    autoApprovalCriteria?: {
        type: 'on-submit' | 'score';
        minPercentage?: number;
    };
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

export type CreateSubmissionTemplateData = Omit<SubmissionTemplate, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateSubmissionTemplateData = Partial<CreateSubmissionTemplateData>;

export async function createSubmissionTemplate(data: CreateSubmissionTemplateData): Promise<string> {
    ensureFirebaseInitialized();
    const templatesCol = collection(db, 'submissionTemplates');
    const newTemplateData = {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };
    try {
        const docRef = await addDoc(templatesCol, newTemplateData);
        return docRef.id;
    } catch (serverError: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: templatesCol.path,
            operation: 'create',
            requestResourceData: newTemplateData
        }));
        throw serverError;
    }
}

export async function updateSubmissionTemplate(id: string, data: UpdateSubmissionTemplateData): Promise<void> {
    ensureFirebaseInitialized();
    const templateDoc = doc(db, 'submissionTemplates', id);
    const updateData = {
        ...data,
        updatedAt: serverTimestamp(),
    };
    try {
        await updateDoc(templateDoc, updateData);
    } catch (serverError: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: templateDoc.path,
            operation: 'update',
            requestResourceData: updateData
        }));
        throw serverError;
    }
}

export async function getAllSubmissionTemplates(): Promise<SubmissionTemplate[]> {
    ensureFirebaseInitialized();
    const templatesCol = collection(db, 'submissionTemplates');
    const q = query(templatesCol, orderBy('updatedAt', 'desc'));
    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubmissionTemplate));
    } catch (serverError: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: templatesCol.path,
            operation: 'list'
        }));
        throw serverError;
    }
}

export async function getSubmissionTemplateById(id: string): Promise<SubmissionTemplate | undefined> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'submissionTemplates', id);
    try {
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } as SubmissionTemplate : undefined;
    } catch (serverError: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: docRef.path,
            operation: 'get'
        }));
        throw serverError;
    }
}

export async function deleteSubmissionTemplate(id: string): Promise<void> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'submissionTemplates', id);
    try {
        await deleteDoc(docRef);
    } catch (serverError: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: docRef.path,
            operation: 'delete'
        }));
        throw serverError;
    }
}


// --- Submission ---

export interface Submission {
    id: string;
    userId: string;
    courseId: string;
    templateId: string;
    answers: { [fieldId: string]: string }; // URL for files, text for others
    status: 'pending' | 'approved' | 'rejected' | 'auto-passed';
    score?: number;
    maxScore?: number;
    submittedAt: Timestamp;
    reviewedAt?: Timestamp;
    reviewerId?: string;
    triggerType?: 'before-enroll' | 'after-learning';
    appointmentId?: string;
}

export type CreateSubmissionData = Omit<Submission, 'id' | 'submittedAt' | 'reviewedAt' | 'status' | 'score' | 'maxScore'> & {
    answers: { [fieldId: string]: string | File };
};

export async function createSubmission(data: CreateSubmissionData): Promise<string> {
    ensureFirebaseInitialized();
    const { storage } = initializeFirebase();
    // For appointment evaluations, create a unique ID. Otherwise, use the user+template composite key.
    const submissionId = data.appointmentId
        ? doc(collection(db, `courses/${data.courseId}/submissions`)).id
        : `${data.userId}_${data.templateId}`;
        
    const submissionRef = doc(db, `courses/${data.courseId}/submissions`, submissionId);

    const answersToSave: { [key: string]: string } = {};
    const filesToUpload: { fieldId: string, file: File }[] = [];
    
    // Separate files from text answers
    for (const fieldId in data.answers) {
        const answer = data.answers[fieldId];
        if (answer instanceof File) {
            filesToUpload.push({ fieldId, file: answer });
        } else if (typeof answer === 'string') {
            answersToSave[fieldId] = answer;
        }
    }
    
    // Upload files and get their URLs
    if (filesToUpload.length > 0) {
        const fileUrls = await Promise.all(
            filesToUpload.map(async ({ fieldId, file }) => {
                const filePath = `submissions/${data.userId}/${data.courseId}/${submissionId}/${fieldId}-${file.name}`;
                const fileRef = ref(storage, filePath);
                const uploadTask = uploadBytesResumable(fileRef, file);
                await uploadTask;
                const url = await getDownloadURL(uploadTask.snapshot.ref);
                return { fieldId, url };
            })
        );
    
        fileUrls.forEach(({ fieldId, url }) => {
            answersToSave[fieldId] = url;
        });
    }

    const template = await getSubmissionTemplateById(data.templateId);
    let status: Submission['status'] = 'pending';
    if (template?.approvalType === 'auto' && template.autoApprovalCriteria?.type === 'on-submit' && !data.appointmentId) {
        status = 'auto-passed';
    } else if (data.appointmentId) {
        // Evaluations submitted by teachers are auto-approved.
        status = 'approved';
    }

    const finalData: any = {
        userId: data.userId,
        courseId: data.courseId,
        templateId: data.templateId,
        answers: answersToSave,
        status: status,
        submittedAt: serverTimestamp(),
    };

    if (data.triggerType) finalData.triggerType = data.triggerType;
    if (data.appointmentId) finalData.appointmentId = data.appointmentId;
    if (data.reviewerId) finalData.reviewerId = data.reviewerId;

    try {
        await setDoc(submissionRef, finalData, { merge: true });
        
        if(data.triggerType === 'before-enroll' && status === 'auto-passed') {
            await checkAndEnrollUserAfterSubmission(data.userId, data.courseId);
        }

        // Only trigger Slack notification for student submissions, not teacher evaluations
        if (!data.appointmentId) {
            const notificationTriggerRef = doc(collection(db, 'submissionNotifications'));
            await setDoc(notificationTriggerRef, {
                submissionPath: submissionRef.path,
                createdAt: serverTimestamp(),
                source: 'createSubmission_client'
            });
        }

        return submissionId;

    } catch (serverError: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: submissionRef.path,
            operation: 'create',
            requestResourceData: finalData
        }));
        throw serverError;
    }
}


export async function getSubmission(courseId: string, submissionId: string): Promise<Submission | null> {
    ensureFirebaseInitialized();
    const submissionRef = doc(db, `courses/${courseId}/submissions`, submissionId);
    try {
        const docSnap = await getDoc(submissionRef);
        return docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } as Submission : null;
    } catch (serverError: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: submissionRef.path,
            operation: 'get'
        }));
        throw serverError;
    }
}


export async function getSubmissionStatus(userId: string, courseId: string, templateId: string): Promise<Submission['status'] | null> {
    ensureFirebaseInitialized();
    const submissionId = `${userId}_${templateId}`;
    try {
        const submission = await getSubmission(courseId, submissionId);
        return submission?.status || null;
    } catch (error) {
        console.warn('Could not check submission status (likely does not exist yet):', error);
        return null;
    }
}


export interface SubmissionWithDetails extends Submission {
    studentName: string;
    courseTitle: string | { vi: string, en: string };
    templateTitle: string | { vi: string, en: string };
    templateType: 'normal' | 'evaluation';
}

export async function getSubmissions(filter: 'all' | 'pending' | 'approved' | 'rejected' = 'all'): Promise<SubmissionWithDetails[]> {
    ensureFirebaseInitialized();
    const submissionsColGroup = collectionGroup(db, 'submissions');
    
    let q;
    if (filter === 'all') {
        q = query(submissionsColGroup, orderBy('submittedAt', 'desc'));
    } else {
        q = query(submissionsColGroup, where('status', '==', filter), orderBy('submittedAt', 'desc'));
    }

    try {
        const snapshot = await getDocs(q);
        const submissions = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Submission));
        
        if (submissions.length === 0) return [];
        
        const userIds = [...new Set(submissions.map(s => s.userId))];
        const courseIds = [...new Set(submissions.map(s => s.courseId))];
        const templateIds = [...new Set(submissions.map(s => s.templateId))];

        const [users, courses, templates] = await Promise.all([
            Promise.all(userIds.map(id => getDoc(doc(db, 'users', id)))),
            Promise.all(courseIds.map(id => getDoc(doc(db, 'courses', id)))),
            Promise.all(templateIds.map(id => getDoc(doc(db, 'submissionTemplates', id))))
        ]);

        const usersMap = new Map(users.map(doc => [doc.id, doc.data()?.name || 'Unknown User']));
        const coursesMap = new Map(courses.map(doc => [doc.id, doc.data()?.title || 'Unknown Course']));
        const templatesMap = new Map(templates.map(doc => [doc.id, doc.data()]));
        
        return submissions.map(sub => ({
            ...sub,
            studentName: usersMap.get(sub.userId)!,
            courseTitle: coursesMap.get(sub.courseId) || 'Unknown Course',
            templateTitle: templatesMap.get(sub.templateId)?.title || 'Unknown Template',
            templateType: templatesMap.get(sub.templateId)?.type || 'normal',
        }));
    } catch (serverError: any) {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: 'submissions (collection group)',
            operation: 'list'
        }));
        throw serverError;
    }
}


export async function updateSubmissionStatus(courseId: string, submissionId: string, status: 'approved' | 'rejected', reviewerId: string): Promise<void> {
    ensureFirebaseInitialized();
    const submissionRef = doc(db, 'courses', courseId, 'submissions', submissionId);
    
    const submissionSnap = await getDoc(submissionRef);
    if (!submissionSnap.exists()) throw new Error("Submission not found");
    const submissionData = submissionSnap.data() as Submission;

    const updateData = {
        status,
        reviewerId,
        reviewedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.update(submissionRef, updateData);
    
    // Create a notification for the student
    const notificationRef = doc(collection(db, 'notifications'));
    const courseDoc = await getDoc(doc(db, 'courses', submissionData.courseId));
    const courseTitle = courseDoc.exists() ? (courseDoc.data()?.title.vi || courseDoc.data()?.title.en) : 'the course';
    
    batch.set(notificationRef, {
        userId: submissionData.userId,
        titleKey: status === 'approved' ? 'notif_submission_approved_title' : 'notif_submission_rejected_title',
        messageKey: status === 'approved' ? 'notif_submission_approved_message' : 'notif_submission_rejected_message',
        messageParams: { courseTitle },
        link: `/courses/${submissionData.courseId}`,
        isRead: false,
        createdAt: serverTimestamp(),
    });


    try {
        await batch.commit();
        // After approval, check the flow status
        if (status === 'approved' && submissionData.triggerType) {
            await checkAndEnrollUserAfterSubmission(submissionData.userId, submissionData.courseId);
        }
    } catch (serverError: any) {
         errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: submissionRef.path,
            operation: 'update',
            requestResourceData: updateData,
        }));
        throw serverError;
    }
}

export async function checkAndEnrollUserAfterSubmission(userId: string, courseId: string) {
    ensureFirebaseInitialized();
    const checkAndEnroll = httpsCallable(functions, 'checkAndEnrollUserAfterSubmission');
    return checkAndEnroll({ userId, courseId });
}
