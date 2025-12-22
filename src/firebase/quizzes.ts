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
    questions: QuizQuestion[];
    createdBy: string;
    createdAt: any;
    updatedAt: any;
}

export type CreateQuizData = Omit<Quiz, 'id' | 'createdAt' | 'updatedAt'>;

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
        // Also update the document with its own ID for easier reference later
        await updateDoc(docRef, { id: docRef.id });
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
