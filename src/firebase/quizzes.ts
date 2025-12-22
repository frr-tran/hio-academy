'use client';
import {
    getFirestore,
    collection,
    addDoc,
    serverTimestamp,
    Firestore,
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
