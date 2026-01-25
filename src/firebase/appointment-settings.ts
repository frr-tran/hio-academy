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

export interface AppointmentSetting {
    id: string;
    name: string | { vi: string, en: string };
    type: 'online' | 'offline';
    onlineCallType?: 'internal' | 'google-meet';
    appointmentLength: number; // in minutes
    availableTimes: string[];
    address?: string;
    startTime?: string;
    endTime?: string;
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    requiresEvaluation?: boolean;
    evaluationTemplateIds?: string[];
    defaultEvaluationTemplateId?: string;
}

export type CreateAppointmentSettingData = Omit<AppointmentSetting, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateAppointmentSettingData = Partial<Omit<AppointmentSetting, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>;

export async function createAppointmentSetting(data: CreateAppointmentSettingData): Promise<string> {
    ensureFirebaseInitialized();
    const settingsCol = collection(db, 'appointmentSettings');
    
    const newSettingData = {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };

    try {
        const docRef = await addDoc(settingsCol, newSettingData);
        return docRef.id;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: settingsCol.path,
            operation: 'create',
            requestResourceData: newSettingData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function updateAppointmentSetting(id: string, data: UpdateAppointmentSettingData): Promise<void> {
    ensureFirebaseInitialized();
    const settingDoc = doc(db, 'appointmentSettings', id);
    const updateData = {
        ...data,
        updatedAt: serverTimestamp(),
    };

    try {
        await updateDoc(settingDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: settingDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function getAllAppointmentSettings(): Promise<AppointmentSetting[]> {
    ensureFirebaseInitialized();
    const settingsCol = collection(db, 'appointmentSettings');
    const q = query(settingsCol, orderBy('createdAt', 'desc'));

    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AppointmentSetting));
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: settingsCol.path,
            operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function getAppointmentSettingById(id: string): Promise<AppointmentSetting | undefined> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'appointmentSettings', id);
    try {
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } as AppointmentSetting : undefined;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'get',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function deleteAppointmentSetting(id: string): Promise<void> {
    ensureFirebaseInitialized();
    const docRef = doc(db, 'appointmentSettings', id);
    try {
        await deleteDoc(docRef);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}
