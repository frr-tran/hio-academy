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

export interface Action {
    id: string;
    name: string;
    description?: string;
    type: 'quiz' | 'approval' | 'videoSubmission' | 'interview';
    defaultConfig?: {
        quizId?: string;
        prompt?: string;
        description?: string;
    };
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

export type CreateActionData = Omit<Action, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateActionData = Partial<Omit<Action, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>>;

export async function createAction(data: CreateActionData): Promise<string> {
    ensureFirebaseInitialized();
    const actionsCol = collection(db, 'actions');
    
    const newActionData = {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };

    try {
        const docRef = await addDoc(actionsCol, newActionData);
        return docRef.id;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: actionsCol.path,
            operation: 'create',
            requestResourceData: newActionData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to create action.');
    }
}

export async function updateAction(actionId: string, data: UpdateActionData): Promise<void> {
    ensureFirebaseInitialized();
    const actionDoc = doc(db, 'actions', actionId);

    const updateData = {
        ...data,
        updatedAt: serverTimestamp(),
    };

    try {
        await updateDoc(actionDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: actionDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to update action.');
    }
}

export async function getActionById(id: string): Promise<Action | undefined> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'actions', id);
    try {
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() } as Action;
      }
      return undefined;
    } catch (serverError: any) {
      if (serverError.code === 'permission-denied') {
        const permissionError = new FirestorePermissionError({
          path: docRef.path,
          operation: 'get',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
      throw serverError;
    }
}

export async function getAllActions(): Promise<Action[]> {
    ensureFirebaseInitialized();
    const actionsCol = collection(db, 'actions');
    const q = query(actionsCol, orderBy('createdAt', 'desc'));

    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Action));
    } catch (serverError: any) {
        if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: actionsCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}

export async function deleteAction(actionId: string): Promise<void> {
    ensureFirebaseInitialized();
    const actionDoc = doc(db, 'actions', actionId);
    try {
        await deleteDoc(actionDoc);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: actionDoc.path,
            operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to delete action.');
    }
}
