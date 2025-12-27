

'use client';
import {
    getFirestore,
    collection,
    getDocs,
    doc,
    getDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    orderBy,
    Firestore,
    serverTimestamp,
    Timestamp,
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

export interface CourseFlow {
    id: string;
    name: string;
    triggerGroups: {
        triggerType: string;
        actions: { type: string; config?: any }[];
    }[];
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

export type CreateCourseFlowData = Omit<CourseFlow, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateCourseFlowData = Partial<Omit<CourseFlow, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>>;


export async function createCourseFlow(data: CreateCourseFlowData): Promise<string> {
    ensureFirebaseInitialized();
    const flowsCol = collection(db, 'courseFlows');
    const newFlowData = {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };
    try {
        const docRef = await addDoc(flowsCol, newFlowData);
        return docRef.id;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: flowsCol.path,
            operation: 'create',
            requestResourceData: newFlowData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function updateCourseFlow(id: string, data: UpdateCourseFlowData): Promise<void> {
    ensureFirebaseInitialized();
    const flowDoc = doc(db, 'courseFlows', id);
    const updateData = {
        ...data,
        updatedAt: serverTimestamp(),
    };
    try {
        await updateDoc(flowDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: flowDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}


export async function getAllCourseFlows(): Promise<CourseFlow[]> {
    ensureFirebaseInitialized();
    const flowsCol = collection(db, 'courseFlows');
    // Removed orderBy to fix permission issue due to missing index
    const q = query(flowsCol);

    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CourseFlow));
    } catch (serverError: any) {
        if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: flowsCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}

export async function getCourseFlowById(id: string): Promise<CourseFlow | undefined> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'courseFlows', id);
    try {
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } as CourseFlow : undefined;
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

export async function deleteCourseFlow(id: string): Promise<void> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'courseFlows', id);
    try {
        await deleteDoc(docRef);
    } catch (serverError: any) {
         if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: docRef.path,
                operation: 'delete',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}
