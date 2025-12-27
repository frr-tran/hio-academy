
'use client';
import {
    getFirestore,
    collection,
    query,
    where,
    orderBy,
    limit,
    getDocs,
    doc,
    updateDoc,
    writeBatch,
    Firestore,
    Timestamp,
    addDoc,
    serverTimestamp,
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

export interface Notification {
    id: string;
    userId: string;
    title: string; // Fallback for old notifications
    message: string; // Fallback for old notifications
    titleKey?: string;
    messageKey?: string;
    messageParams?: Record<string, string>;
    link: string;
    isRead: boolean;
    createdAt: Timestamp;
    senderId?: string;
}

export async function getUserNotifications(userId: string, count: number = 10): Promise<Notification[]> {
    ensureFirebaseInitialized();
    // Reads from the root /notifications collection, filtered by userId.
    const notificationsCol = collection(db, 'notifications');
    const q = query(
        notificationsCol, 
        where('userId', '==', userId), 
        orderBy('createdAt', 'desc'), 
        limit(count)
    );
    
    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notification));
    } catch (serverError: any) {
        if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: notificationsCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}

export async function getAllUserNotifications(userId: string): Promise<Notification[]> {
    ensureFirebaseInitialized();
    const notificationsCol = collection(db, 'notifications');
    const q = query(
        notificationsCol, 
        where('userId', '==', userId), 
        orderBy('createdAt', 'desc')
    );
    
    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notification));
    } catch (serverError: any) {
        if (serverError.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: notificationsCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw serverError;
    }
}


export async function markNotificationAsRead(userId: string, notificationId: string): Promise<void> {
    ensureFirebaseInitialized();
    // The path is now to the root collection.
    const notificationRef = doc(db, 'notifications', notificationId);
    try {
        // We still need to check ownership in security rules before this succeeds.
        await updateDoc(notificationRef, { isRead: true });
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: notificationRef.path,
            operation: 'update',
            requestResourceData: { isRead: true },
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function markAllNotificationsAsRead(userId: string): Promise<void> {
    ensureFirebaseInitialized();
    const notificationsCol = collection(db, 'notifications');
    const q = query(notificationsCol, where('userId', '==', userId), where('isRead', '==', false));

    try {
        const snapshot = await getDocs(q);
        if (snapshot.empty) {
            return;
        }

        const batch = writeBatch(db);
        snapshot.docs.forEach(doc => {
            batch.update(doc.ref, { isRead: true });
        });

        await batch.commit();
    } catch (serverError: any) {
        // This is a bit tricky for batch writes. We'll report a general error on the collection.
        const permissionError = new FirestorePermissionError({
            path: notificationsCol.path,
            operation: 'update', // Batch update is conceptually an update operation
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function deleteAllUserNotifications(userId: string): Promise<void> {
    ensureFirebaseInitialized();
    const notificationsCol = collection(db, 'notifications');
    const q = query(notificationsCol, where('userId', '==', userId));

    try {
        const snapshot = await getDocs(q);
        if (snapshot.empty) {
            return;
        }

        const batch = writeBatch(db);
        snapshot.docs.forEach(doc => {
            batch.delete(doc.ref);
        });

        await batch.commit();
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: notificationsCol.path,
            operation: 'delete', // Batch delete is conceptually a delete operation
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}
