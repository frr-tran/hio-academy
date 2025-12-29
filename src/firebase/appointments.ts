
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
    updateDoc,
    Timestamp,
    where,
    limit,
    getDoc,
    writeBatch,
} from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { errorEmitter } from './error-emitter';
import { FirestorePermissionError } from './errors';
import { getFunctions, httpsCallable } from 'firebase/functions';

let db: Firestore;
let functions: any;

function ensureFirebaseInitialized() {
    if (!db) {
        const services = initializeFirebase();
        db = services.firestore;
        functions = getFunctions(services.firebaseApp, 'us-central1');
    }
}

export interface Appointment {
    id?: string;
    studentId: string;
    studentName: string;
    courseId: string;
    courseTitle: string;
    teacherId: string;
    requestedSlot: Date;
    status: 'pending' | 'approved' | 'rejected';
    callLink?: string;
    callStatus?: 'passed' | 'failed';
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
    isOffline?: boolean;
    address?: string;
    triggerType?: 'before-enroll' | 'after-learning';
}

export async function createAppointment(data: Omit<Appointment, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    ensureFirebaseInitialized();
    const batch = writeBatch(db);

    const newAppointmentRef = doc(collection(db, 'appointments'));
    
    const newAppointmentData: any = {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };
    
    // Firestore does not support `undefined` values.
    // Ensure address and triggerType are either a string or not present at all.
    if (newAppointmentData.address === undefined) {
        delete newAppointmentData.address;
    }
     if (newAppointmentData.triggerType === undefined) {
        delete newAppointmentData.triggerType;
    }

    batch.set(newAppointmentRef, newAppointmentData);
    
    // Always trigger notification for appointments that need approval
    const notificationTriggerRef = doc(collection(db, 'appointmentNotifications'));
    batch.set(notificationTriggerRef, {
        appointmentId: newAppointmentRef.id,
        createdAt: serverTimestamp(),
    });
    

    try {
        await batch.commit();
        return newAppointmentRef.id;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: 'appointments or appointmentNotifications',
            operation: 'create',
            requestResourceData: newAppointmentData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function getAppointments(): Promise<Appointment[]> {
    ensureFirebaseInitialized();
    const appointmentsCol = collection(db, 'appointments');
    const q = query(appointmentsCol, orderBy('createdAt', 'desc'));
    try {
        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                requestedSlot: (data.requestedSlot as Timestamp).toDate(),
                createdAt: data.createdAt,
                updatedAt: data.updatedAt,
            } as Appointment;
        });
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: appointmentsCol.path,
            operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function updateAppointmentStatus(appointmentId: string, status: 'approved' | 'rejected'): Promise<void> {
    ensureFirebaseInitialized();
    const appointmentDoc = doc(db, 'appointments', appointmentId);
    
    const updateData: any = {
        status,
        updatedAt: serverTimestamp(),
    };
    
    // Generate a call link when the appointment is approved and it's not offline
    const appointmentSnap = await getDoc(appointmentDoc);
    const isOffline = appointmentSnap.data()?.isOffline;

    if (status === 'approved' && !isOffline) {
        updateData.callLink = `/call/${appointmentId}`;
    }

    try {
        await updateDoc(appointmentDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: appointmentDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}

export async function updateCallStatus(appointmentId: string, callStatus: 'passed' | 'failed', courseId: string, studentId: string, triggerType?: string | null): Promise<any> {
    ensureFirebaseInitialized();
    const updateStatusFunction = httpsCallable(functions, 'updateAppointmentCallStatus');
    
    try {
        // The callable function now returns the result of _checkFlowStatusAndProceed
        const result = await updateStatusFunction({ appointmentId, callStatus, courseId, studentId, triggerType });
        return result.data as any; // This will include { status, message, nextAction }
    } catch (error: any) {
        console.error("Cloud function 'updateAppointmentCallStatus' failed:", error);
        throw new Error(error.message || "Failed to update call status via cloud function.");
    }
}


export async function getAppointmentForCourse(userId: string, courseId: string, triggerType?: string | null): Promise<Appointment | null> {
    ensureFirebaseInitialized();
    const appointmentsCol = collection(db, 'appointments');
    
    let q;
    if (triggerType) {
         q = query(
            appointmentsCol,
            where('studentId', '==', userId),
            where('courseId', '==', courseId),
            where('triggerType', '==', triggerType),
            orderBy('createdAt', 'desc'),
            limit(1)
        );
    } else {
        q = query(
            appointmentsCol,
            where('studentId', '==', userId),
            where('courseId', '==', courseId),
            orderBy('createdAt', 'desc'),
            limit(1)
        );
    }


    try {
        const snapshot = await getDocs(q);
        if (snapshot.empty) {
            return null;
        }
        const doc = snapshot.docs[0];
        const data = doc.data();
        return {
            id: doc.id,
            ...data,
            requestedSlot: (data.requestedSlot as Timestamp).toDate(),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
        } as Appointment;
    } catch (serverError: any) {
        // Don't throw a global error if permission is denied, just return null
        if (serverError.code === 'permission-denied') {
             console.warn("Permission denied when checking for existing appointment. This may be expected for non-admins.");
             return null;
        }
        // For other errors, log it and re-throw
        console.error("Error fetching appointment for course:", serverError);
        throw serverError;
    }
}

export async function checkAppointmentStatus(userId: string, courseId: string, triggerType: 'before-enroll' | 'after-learning'): Promise<'passed' | null> {
    ensureFirebaseInitialized();
    const appointmentsCol = collection(db, 'appointments');
    const q = query(
        appointmentsCol,
        where('studentId', '==', userId),
        where('courseId', '==', courseId),
        where('callStatus', '==', 'passed'),
        where('triggerType', '==', triggerType),
        limit(1)
    );

    try {
        const snapshot = await getDocs(q);
        if (snapshot.empty) {
            return null;
        }
        return 'passed';
    } catch (error) {
        console.error("Error checking appointment status:", error);
        return null;
    }
}
