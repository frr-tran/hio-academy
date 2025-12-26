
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

export interface Popup {
    id: string;
    title: string;
    content: string;
    contentType: 'html' | 'text';
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

export type CreatePopupData = Omit<Popup, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdatePopupData = Partial<Omit<Popup, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>>;

export async function createPopup(data: CreatePopupData): Promise<string> {
    ensureFirebaseInitialized();
    const popupsCol = collection(db, 'popups');
    const newPopupData = {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };
    try {
        const docRef = await addDoc(popupsCol, newPopupData);
        return docRef.id;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: popupsCol.path,
            operation: 'create',
            requestResourceData: newPopupData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function updatePopup(id: string, data: UpdatePopupData): Promise<void> {
    ensureFirebaseInitialized();
    const popupDoc = doc(db, 'popups', id);
    const updateData = {
        ...data,
        updatedAt: serverTimestamp(),
    };
    try {
        await updateDoc(popupDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: popupDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function getAllPopups(): Promise<Popup[]> {
    ensureFirebaseInitialized();
    const popupsCol = collection(db, 'popups');
    const q = query(popupsCol, orderBy('updatedAt', 'desc'));

    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Popup));
    } catch (serverError: any) {
        if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: popupsCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}

export async function getPopupById(id: string): Promise<Popup | undefined> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'popups', id);
    try {
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } as Popup : undefined;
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

export async function deletePopup(id: string): Promise<void> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'popups', id);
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
