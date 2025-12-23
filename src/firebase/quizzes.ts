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
    where
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { initializeFirebase } from '@/firebase';
import { errorEmitter } from './error-emitter';
import { FirestorePermissionError } from './errors';
import { Quiz, QuizSubmission, CreateQuizData, UpdateQuizData } from '@/models/quiz';
import { enrollInCourse } from './courses';

let db: Firestore;
let functions: any;

function ensureFirebaseInitialized() {
    if (!db) {
        const services = initializeFirebase();
        db = services.firestore;
        functions = services.functions;
    }
}

export { type Quiz, type QuizSubmission, type CreateQuizData, type UpdateQuizData };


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
export async function submitQuizViaFunction(
    userId: string,
    quizId: string, 
    answers: Record<string, string>,
    courseId: string | null
): Promise<{ passed: boolean; score: number; status: string; }> {
    ensureFirebaseInitialized();
    const submitQuiz = httpsCallable(functions, 'handleQuizFlow');
    try {
        const result = await submitQuiz({ action: 'submitQuiz', quizId, answers, courseId });
        const data = result.data as { passed: boolean; score: number; status: string; };

        // If the user passed and there's a courseId, enroll them automatically
        if (data.passed && courseId) {
            try {
                await enrollInCourse(userId, courseId);
            } catch (enrollError) {
                console.error(`Auto-enrollment failed for course ${courseId} after passing quiz:`, enrollError);
                // We don't re-throw here, as the quiz submission was successful.
                // The user can still enroll manually. We could show a toast here if needed.
            }
        }

        return data;
    } catch (error) {
        console.error("Cloud function 'submitQuiz' failed:", error);
        throw error;
    }
}