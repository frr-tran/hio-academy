
'use client';
import {
    getFirestore,
    collection,
    getDocs,
    query,
    orderBy,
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

export interface CourseFlow {
    id: string;
    name: string;
    // other properties as defined in your backend.json
}

export async function getAllCourseFlows(): Promise<CourseFlow[]> {
    ensureFirebaseInitialized();
    const flowsCol = collection(db, 'courseFlows');
    const q = query(flowsCol, orderBy('name', 'asc'));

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

