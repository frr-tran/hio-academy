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
import { Quiz, QuizSubmission, CreateQuizData, UpdateQuizData, QuizQuestion, QuestionGroup } from '@/models/quiz';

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
        id: q.id || doc(collection(db, 'temp')).id,
    }));

    const groupsWithIds = (data.groups || []).map((g: Partial<QuestionGroup>) => ({
        ...g,
        id: g.id || doc(collection(db, 'temp')).id,
        questions: (g.questions || []).map((q: Partial<QuizQuestion>) => ({
            ...q,
            id: q.id || doc(collection(db, 'temp')).id,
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
    answers: Record<string, any>,
    courseId: string | null
): Promise<{ submission: QuizSubmission | null, flowResult?: any }> {
    ensureFirebaseInitialized();
    const { auth } = initializeFirebase();
    const user = auth.currentUser;
    if (!user) throw new Error("User not authenticated.");

    const submitQuiz = httpsCallable(functions, 'handleQuizFlow');
    try {
        const { quiz } = await getQuizByIdViaFunction(quizId);
        if (!quiz) throw new Error("Quiz not found during submission process.");
        
        const allQuestions = [...(quiz.questions || []), ...(quiz.groups || []).flatMap(g => g.questions)];

        const serializableAnswers = Object.entries(answers).map(([qId, answer]) => {
            const question = allQuestions.find(q => q.id === qId);
            const questionText = (typeof question?.text === 'string') ? question.text : (question?.text?.vi || question?.text?.en || '');
            return {
                questionId: qId,
                questionText: questionText,
                answer: answer,
            };
        });

        const result = await submitQuiz({ action: 'submitQuiz', quizId, answers: serializableAnswers, courseId });
        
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
