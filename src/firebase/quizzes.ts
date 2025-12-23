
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
    getDoc,
    where
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { initializeFirebase } from '@/firebase';
import { errorEmitter } from './error-emitter';
import { FirestorePermissionError } from './errors';

let db: Firestore;
let functions: any;

function ensureFirebaseInitialized() {
    if (!db) {
        const services = initializeFirebase();
        db = services.firestore;
        functions = services.functions;
    }
}

export interface QuizQuestion {
    text: string;
    type: 'single-choice' | 'multiple-choice' | 'text' | 'textarea';
    options?: { text: string; isCorrect: boolean }[];
    explanation?: string;
    hasCorrectAnswer?: boolean;
}

export interface Quiz {
    id: string;
    title: string;
    description?: string;
    isPublic: boolean;
    requiresApproval?: boolean;
    questions: QuizQuestion[];
    createdBy: string;
    createdAt: any;
    updatedAt: any;
}

export interface QuizSubmission {
    id: string;
    quizId: string;
    quizTitle: string;
    userId: string;
    userName: string;
    submittedAt: any;
    status: 'pending-approval' | 'approved' | 'rejected' | 'auto-passed';
    score?: number;
    requiresApproval: boolean;
    reviewedBy?: string;
    reviewedAt?: any;
    answers: { questionText: string; answer: any }[];
}


export type CreateQuizData = Omit<Quiz, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateQuizData = Partial<Omit<Quiz, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>>;


export async function createQuiz(data: CreateQuizData): Promise<string> {
    ensureFirebaseInitialized();
    const quizzesCol = collection(db, 'quizzes');
    
    const newQuizData = {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };

    try {
        const docRef = await addDoc(quizzesCol, newQuizData);
        return docRef.id;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: quizzesCol.path,
            operation: 'create',
            requestResourceData: newQuizData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to create quiz.');
    }
}

export async function updateQuiz(quizId: string, data: UpdateQuizData): Promise<void> {
    ensureFirebaseInitialized();
    const quizDoc = doc(db, 'quizzes', quizId);

    const updateData = {
        ...data,
        updatedAt: serverTimestamp(),
    };

    try {
        await updateDoc(quizDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: quizDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to update quiz.');
    }
}


export async function getAllQuizzesForStaff(): Promise<Quiz[]> {
    ensureFirebaseInitialized();
    const quizzesCol = collection(db, 'quizzes');
    const q = query(quizzesCol, orderBy('updatedAt', 'desc'));

    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Quiz));
    } catch (serverError: any) {
        if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: quizzesCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}

export async function deleteQuiz(quizId: string): Promise<void> {
    ensureFirebaseInitialized();
    const quizDoc = doc(db, 'quizzes', quizId);
    try {
        await deleteDoc(quizDoc);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: quizDoc.path,
            operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to delete quiz.');
    }
}

// Client-side function to call the new Cloud Function
export async function getQuizByIdViaFunction(quizId: string): Promise<{ quiz: Quiz | null; submission: QuizSubmission | null }> {
    ensureFirebaseInitialized();
    const getQuiz = httpsCallable(functions, 'handleQuizFlow');
    try {
        const result = await getQuiz({ action: 'getQuiz', quizId });
        return (result.data as { quiz: Quiz | null; submission: QuizSubmission | null });
    } catch (error) {
        console.error("Cloud function 'getQuiz' failed:", error);
        throw error;
    }
}

// Client-side function to submit quiz answers via Cloud Function
export async function submitQuizViaFunction(quizId: string, answers: Record<string, string>): Promise<{ passed: boolean; score: number; status: string; }> {
    ensureFirebaseInitialized();
    const submitQuiz = httpsCallable(functions, 'handleQuizFlow');
    try {
        const result = await submitQuiz({ action: 'submitQuiz', quizId, answers });
        return result.data as { passed: boolean; score: number; status: string; };
    } catch (error) {
        console.error("Cloud function 'submitQuiz' failed:", error);
        throw error;
    }
}
