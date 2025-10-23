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
    title: string;
    message: string;
    link: string;
    isRead: boolean;
    createdAt: Timestamp;
    senderId: string;
}

export interface CreateNotificationData {
    userId: string; // The recipient's UID
    senderId: string; // The sender's UID
    title: string;
    message: string;
    link: string;
}

export async function createNotification(data: CreateNotificationData): Promise<void> {
    ensureFirebaseInitialized();
    // Notifications are stored under the recipient's user document
    const notificationsCol = collection(db, 'users', data.userId, 'notifications');
    const notificationData = {
        userId: data.userId,
        senderId: data.senderId,
        title: data.title,
        message: data.message,
        link: data.link,
        isRead: false,
        createdAt: serverTimestamp(),
    };

    try {
        await addDoc(notificationsCol, notificationData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: notificationsCol.path,
            operation: 'create',
            requestResourceData: notificationData,
        });
        errorEmitter.emit('permission-error', permissionError);
        // We don't re-throw here because notification creation is often a
        // "fire-and-forget" action that shouldn't block the primary user flow.
        console.error("Failed to create notification:", serverError);
    }
}

export async function getUserNotifications(userId: string, count: number = 10): Promise<Notification[]> {
    ensureFirebaseInitialized();
    const notificationsCol = collection(db, 'users', userId, 'notifications');
    const q = query(notificationsCol, orderBy('createdAt', 'desc'), limit(count));
    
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
    const notificationRef = doc(db, 'users', userId, 'notifications', notificationId);
    try {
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
    const notificationsCol = collection(db, 'users', userId, 'notifications');
    const q = query(notificationsCol, where('isRead', '==', false));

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
