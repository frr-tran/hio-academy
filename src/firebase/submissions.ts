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
} from 'firebase/firestore';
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

export interface QuizSubmission {
    id: string;
    quizId: string;
    quizTitle: string;
    userId: string;
    userName: string;
    submittedAt: Timestamp;
    status: 'pending-approval' | 'approved' | 'rejected' | 'auto-passed';
    score?: number;
    requiresApproval: boolean;
    reviewedBy?: string;
    reviewedAt?: Timestamp;
    answers: { questionText: string; answer: any }[];
    courseId?: string; // Add courseId to submission
}

export async function getSubmissions(): Promise<QuizSubmission[]> {
    ensureFirebaseInitialized();
    const submissionsCol = collection(db, 'quizSubmissions');
    const q = query(submissionsCol, orderBy('submittedAt', 'desc'));

    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => {
            const data = doc.data();
            return { 
                id: doc.id, 
                ...data,
                // Convert Firestore Timestamp to JS Date object
                submittedAt: (data.submittedAt as Timestamp),
             } as QuizSubmission
        });
    } catch (serverError: any) {
        if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: submissionsCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}


export async function updateSubmissionStatus(submissionId: string, status: 'approved' | 'rejected', reviewerId: string): Promise<void> {
    ensureFirebaseInitialized();

    if (status === 'approved') {
        const approveFunction = httpsCallable(functions, 'handleQuizFlow');
        try {
            await approveFunction({ action: 'approveSubmission', submissionId });
        } catch (error: any) {
            console.error("Cloud function 'approveSubmission' failed:", error);
            throw new Error(error.message || "Failed to approve submission via cloud function.");
        }
    } else { // Handle 'rejected' status directly
        const submissionRef = doc(db, 'quizSubmissions', submissionId);
        const updateData = {
            status: status,
            reviewedBy: reviewerId,
            reviewedAt: serverTimestamp(),
        };

        try {
            await updateDoc(submissionRef, updateData);
        } catch (serverError: any) {
             if (serverError.code === 'permission-denied') {
                const permissionError = new FirestorePermissionError({
                    path: submissionRef.path,
                    operation: 'update',
                    requestResourceData: updateData
                });
                errorEmitter.emit('permission-error', permissionError);
            }
            throw serverError;
        }
    }
}
