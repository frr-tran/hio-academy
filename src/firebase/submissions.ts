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
    collectionGroup,
    where
} from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { errorEmitter } from './error-emitter';
import { FirestorePermissionError } from './errors';

let db: Firestore;

function ensureFirebaseInitialized() {
    if (!db) {
        const services = initializeFirebase();
        db = services.firestore;
    }
}

// ---- SubmissionTemplate Types and Functions ----

export interface SubmissionTemplateField {
    id: string;
    label: { vi: string; en: string };
    type: 'text' | 'textarea' | 'file' | 'radio' | 'email' | 'tel' | 'date';
    required: boolean;
    options?: { text: { vi: string, en: string }; isCorrect?: boolean }[];
    correctAnswer?: any; // For direct answer validation (text, date, etc.)
}

export interface SubmissionTemplateFieldGroup {
    id: string;
    title: { vi: string; en: string };
    fields: SubmissionTemplateField[];
}

export interface SubmissionTemplate {
    id: string;
    title: { vi: string; en: string };
    description: { vi: string; en: string };
    fields: SubmissionTemplateField[];
    fieldGroups?: SubmissionTemplateFieldGroup[];
    approvalType: 'manual' | 'auto';
    autoApprovalCriteria?: {
        type?: 'on-submit' | 'score';
        minPercentage?: number;
    };
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

export type CreateSubmissionTemplateData = Omit<SubmissionTemplate, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateSubmissionTemplateData = Partial<Omit<SubmissionTemplate, 'id' | 'createdBy' | 'createdAt'>>;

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
        const permissionError = new FirestorePermissionError({
            path: templatesCol.path,
            operation: 'create',
            requestResourceData: newTemplateData,
        });
        errorEmitter.emit('permission-error', permissionError);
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
        const permissionError = new FirestorePermissionError({
            path: templateDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function getAllSubmissionTemplates(): Promise<SubmissionTemplate[]> {
    ensureFirebaseInitialized();
    const templatesCol = collection(db, 'submissionTemplates');
    const q = query(templatesCol, orderBy('createdAt', 'desc'));
    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SubmissionTemplate));
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: templatesCol.path,
            operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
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
        const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'get',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function deleteSubmissionTemplate(id: string): Promise<void> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'submissionTemplates', id);
    try {
        await deleteDoc(docRef);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}


// ---- Submission Types and Functions ----

export interface Submission {
  id: string;
  userId: string;
  courseId: string;
  templateId: string;
  answers: { [fieldId: string]: string }; // string can be text value or a file URL
  status: 'pending' | 'approved' | 'rejected' | 'auto-passed';
  score?: number;
  maxScore?: number;
  submittedAt: Timestamp;
  reviewedAt?: Timestamp;
  reviewerId?: string;
}

export async function getSubmission(userId: string, courseId: string, templateId: string): Promise<Submission | null> {
    ensureFirebaseInitialized();
    const submissionId = `${userId}_${templateId}`;
    const submissionRef = doc(db, 'courses', courseId, 'submissions', submissionId);

    try {
        const docSnap = await getDoc(submissionRef);
        if (docSnap.exists()) {
            return { id: docSnap.id, ...docSnap.data() } as Submission;
        }
        return null;
    } catch (error) {
        console.error(`Failed to get submission status for template ${templateId}:`, error);
        return null;
    }
}


export async function getAllSubmissions(): Promise<Submission[]> {
    ensureFirebaseInitialized();
    const submissionsGroup = collectionGroup(db, 'submissions');
    const q = query(submissionsGroup, orderBy('submittedAt', 'desc'));
    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Submission));
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: 'submissions', // collection group query
            operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function updateSubmissionStatus(courseId: string, submissionId: string, status: 'approved' | 'rejected', reviewerId: string): Promise<void> {
    ensureFirebaseInitialized();
    const submissionDoc = doc(db, 'courses', courseId, 'submissions', submissionId);
    const updateData = {
        status,
        reviewerId,
        reviewedAt: serverTimestamp(),
    };
    try {
        await updateDoc(submissionDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: submissionDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}
