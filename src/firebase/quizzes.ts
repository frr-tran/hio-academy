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
import { Quiz, QuizSubmission, CreateQuizData, UpdateQuizData, QuizQuestion, QuestionGroup, BilingualText } from '@/models/quiz';
import { Timestamp } from 'firebase/firestore';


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

// Helper to ensure questions and groups have unique IDs before saving
const ensureUniqueIds = (data: CreateQuizData | UpdateQuizData): CreateQuizData | UpdateQuizData => {
    ensureFirebaseInitialized();
    const questionsWithIds = (data.questions || []).map((q: Partial<QuizQuestion>) => ({
        ...q,
        id: q.id || `q_${Date.now()}_${Math.random()}`,
    }));

    const groupsWithIds = (data.groups || []).map((g: Partial<QuestionGroup>) => ({
        ...g,
        id: g.id || `g_${Date.now()}_${Math.random()}`,
        questions: (g.questions || []).map((q: Partial<QuizQuestion>) => ({
            ...q,
            id: q.id || `q_grouped_${Date.now()}_${Math.random()}`,
        })),
    }));

    return { ...data, questions: questionsWithIds, groups: groupsWithIds };
};


export async function createQuiz(data: CreateQuizData): Promise<string> {
    ensureFirebaseInitialized();
    const quizzesCol = collection(db, 'quizzes');
    
    const dataWithIds = ensureUniqueIds(data);
    
    const newQuizData = {
        ...dataWithIds,
        createdBy: data.createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };

    try {
        const docRef = await addDoc(quizzesCol, newQuizData as any);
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

    const dataWithIds = ensureUniqueIds(data);

    const updateData = {
        ...dataWithIds,
        updatedAt: serverTimestamp(),
    };

    try {
        await updateDoc(quizDoc, updateData as any);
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
    quizId: string,
    answers: Record<string, any>, // This is the raw form data e.g. { answers: { q_id: 'value' } }
    courseId: string | null,
    quizData: Quiz
): Promise<{ submission: QuizSubmission | null, flowResult?: any }> {
    ensureFirebaseInitialized();
    const { auth } = initializeFirebase();
    const user = auth.currentUser;
    if (!user) throw new Error("User not authenticated.");

    const allQuestions = [...(quizData.questions || []), ...(quizData.groups || []).flatMap(g => g.questions)];

    const answersForSubmission = allQuestions.map(q => {
        // The raw form data is { answers: { q_id_1: 'value', q_id_2: 'value' } }
        // So we need to access the inner `answers` object.
        const answerValue = (answers as any).answers[q.id];
        return {
            questionId: q.id,
            questionText: (q.text as BilingualText).vi || (q.text as BilingualText).en || '',
            answer: answerValue !== undefined ? answerValue : null,
        }
    });

    const submitQuiz = httpsCallable(functions, 'handleQuizFlow');
    try {
        const result = await submitQuiz({ 
            action: 'submitQuiz', 
            quizId, 
            answers: answersForSubmission, 
            courseId 
        });
        
        return result.data as { submission: QuizSubmission | null, flowResult?: any };

    } catch (error) {
        console.error("Cloud function 'submitQuiz' failed:", error);
        throw error;
    }
}

export async function checkAndEnrollUserAfterSubmission(userId: string, courseId: string) {
    ensureFirebaseInitialized();
    const checkFunction = httpsCallable(functions, 'checkAndEnrollUserAfterSubmission');
    try {
        const result = await checkFunction({ userId, courseId });
        return result.data as { status: string, message: string, nextAction?: any };
    } catch (error) {
        console.error("Cloud function 'checkAndEnrollUserAfterSubmission' failed:", error);
        throw error;
    }
}