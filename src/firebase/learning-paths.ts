
'use client';
import {
    getFirestore,
    collection,
    addDoc,
    getDocs,
    doc,
    getDoc,
    updateDoc,
    deleteDoc,
    Timestamp,
    query,
    orderBy,
    serverTimestamp,
    Firestore,
    where,
    limit,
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

export interface LearningPath {
    id: string;
    title: string;
    description: string;
    targetCriteria: {
        ageRanges: string[];
        experiences: string[];
        professions: string[];
    };
    courseIds: string[];
    ownerId: string;
    isPublic: boolean;
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// Omit id and other server-generated fields for creation
export type CreateLearningPathData = {
    title: string;
    description: string;
    isPublic: boolean;
    targetCriteria: {
        ageRanges: string[];
        experiences: string[];
        professions: string[];
    };
    courseIds: string[];
    createdBy: string; // This will be the user's UID
};
// For updates, most fields are optional, and we never change the creator.
type UpdateLearningPathData = Partial<Omit<LearningPath, 'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'ownerId'>>;


export async function createLearningPath(data: CreateLearningPathData): Promise<string> {
    ensureFirebaseInitialized();
    const learningPathsCol = collection(db, 'learning-paths');
    const now = serverTimestamp();
    
    const newPathData = {
        ...data,
        ownerId: data.createdBy,
        createdAt: now,
        updatedAt: now,
    };

    try {
        const docRef = await addDoc(learningPathsCol, newPathData);
        return docRef.id;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: learningPathsCol.path,
            operation: 'create',
            requestResourceData: newPathData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to create learning path.');
    }
}

export async function getPublicLearningPaths(): Promise<LearningPath[]> {
    ensureFirebaseInitialized();
    const colRef = collection(db, 'learning-paths');
    // REMOVED: where('isPublic', '==', true) to fetch all paths
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(50));
    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as LearningPath));
    } catch (serverError: any) {
        // Handle potential composite index error gracefully in UI, but emit for debugging
        if (serverError.code === 'failed-precondition') {
            console.error("Firestore composite index for learning paths might be missing.", serverError.message);
        }
        // It's possible this fails due to security rules if a user is not an admin,
        // so we should not always throw a permission error overlay.
        // The calling function should handle an empty array gracefully.
        console.error("getPublicLearningPaths failed:", serverError);
        return []; // Return empty array on error
    }
}

export async function getMyLearningPaths(uid: string): Promise<LearningPath[]> {
    ensureFirebaseInitialized();
    const colRef = collection(db, 'learning-paths');
    const q = query(colRef, where('ownerId', '==', uid), orderBy('updatedAt', 'desc'), limit(50));
     try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as LearningPath));
    } catch (serverError: any) {
        if (serverError.code === 'failed-precondition') {
            console.error("Firestore composite index for user's learning paths might be missing.", serverError.message);
        }
        const permissionError = new FirestorePermissionError({ path: colRef.path, operation: 'list' });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function getAllLearningPathsForStaff(): Promise<LearningPath[]> {
    ensureFirebaseInitialized();
    const colRef = collection(db, 'learning-paths');
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(100));
     try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as LearningPath));
    } catch (serverError: any) {
        if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({ path: colRef.path, operation: 'list' });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}


export async function getLearningPathById(id: string): Promise<LearningPath | undefined> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'learning-paths', id);
    try {
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            return { id: docSnap.id, ...docSnap.data() } as LearningPath;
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

export async function updateLearningPath(id: string, data: UpdateLearningPathData): Promise<void> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'learning-paths', id);
    const updateData = {
        ...data,
        updatedAt: serverTimestamp(),
    };
    try {
        await updateDoc(docRef, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to update learning path.');
    }
}

export async function deleteLearningPath(id: string): Promise<void> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'learning-paths', id);
    try {
        await deleteDoc(docRef);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to delete learning path.');
    }
}
