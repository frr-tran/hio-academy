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
import { AppointmentSetting } from './appointment-settings';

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
    appointmentSettingId?: string;
    onlineCallType?: 'internal' | 'google-meet';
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
    
    if (newAppointmentData.address === undefined) {
        delete newAppointmentData.address;
    }
     if (newAppointmentData.triggerType === undefined) {
        delete newAppointmentData.triggerType;
    }
    if (newAppointmentData.appointmentSettingId === undefined) {
        delete newAppointmentData.appointmentSettingId;
    }


    batch.set(newAppointmentRef, newAppointmentData);
    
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
                requestedSlot: (data.requestedSlot as Timestamp)?.toDate(),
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

export async function updateAppointment(appointmentId: string, data: Partial<Omit<Appointment, 'id'>>, isUpdate: boolean = false): Promise<void> {
    ensureFirebaseInitialized();
    if (data.status === 'approved') {
        const approveFunction = httpsCallable(functions, 'approveAppointmentAndCreateMeetLink');
        await approveFunction({ appointmentId });
    } else if (data.status === 'rejected') {
        const rejectFunction = httpsCallable(functions, 'rejectAppointment');
        await rejectFunction({ appointmentId });
    } else {
        // For other updates, like setting offline appointment details, which are not status changes.
        // This keeps the original logic for non-approval/rejection updates.
        const appointmentDoc = doc(db, 'appointments', appointmentId);
        const updateData: any = {
            ...data,
            updatedAt: serverTimestamp(),
        };

        try {
            await updateDoc(appointmentDoc, updateData);
             // If it is an update, we should also trigger a notification
            if (isUpdate) {
                const appointmentSnap = await getDoc(appointmentDoc);
                const appointmentData = appointmentSnap.data();
                if (appointmentData) {
                    const notificationRef = doc(collection(db, 'notifications'));
                    await addDoc(collection(db, 'notifications'), {
                        userId: appointmentData.studentId,
                        titleKey: 'notif_appointment_updated_title',
                        messageKey: 'notif_appointment_updated_message',
                        messageParams: { courseTitle: appointmentData.courseTitle },
                        link: `/appointment/book?courseId=${appointmentData.courseId}&appointmentSettingId=${appointmentData.appointmentSettingId}&triggerType=${appointmentData.triggerType || ''}`,
                        isRead: false,
                        createdAt: serverTimestamp(),
                    });
                }
            }
        } catch (serverError: any) {
             errorEmitter.emit('permission-error', new FirestorePermissionError({
                path: appointmentDoc.path,
                operation: 'update',
                requestResourceData: updateData,
            }));
            throw serverError;
        }
    }
}


export async function getAppointmentForCourse(userId: string, courseId: string, triggerType?: string | null, appointmentSettingId?: string): Promise<Appointment | null> {
    ensureFirebaseInitialized();
    const appointmentsCol = collection(db, 'appointments');
    
    const constraints: any[] = [
        where('studentId', '==', userId),
        where('courseId', '==', courseId),
        orderBy('createdAt', 'desc'),
        limit(1)
    ];

    if (triggerType) {
        constraints.push(where('triggerType', '==', triggerType));
    }
    if (appointmentSettingId) {
        constraints.push(where('appointmentSettingId', '==', appointmentSettingId));
    }

    const q = query(appointmentsCol, ...constraints);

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
        if (serverError.code === 'permission-denied') {
             console.warn("Permission denied when checking for existing appointment. This may be expected for non-admins.");
             return null;
        }
        console.error("Error fetching appointment for course:", serverError);
        throw serverError;
    }
}

export async function checkAppointmentStatus(userId: string, courseId: string, triggerType: 'before-enroll' | 'after-learning', appointmentSettingId?: string): Promise<'passed' | null> {
    ensureFirebaseInitialized();
    const appointmentsCol = collection(db, 'appointments');
    const constraints: any[] = [
        where('studentId', '==', userId),
        where('courseId', '==', courseId),
        where('callStatus', '==', 'passed'),
        where('triggerType', '==', triggerType),
        limit(1)
    ];

    if (appointmentSettingId) {
        constraints.push(where('appointmentSettingId', '==', appointmentSettingId));
    }

    const q = query(appointmentsCol, ...constraints);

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

export async function updateAppointmentCallStatus(data: { appointmentId: string; callStatus: 'passed' | 'failed'; courseId: string; studentId: string; }): Promise<any> {
    ensureFirebaseInitialized();
    const updateStatus = httpsCallable(functions, 'updateAppointmentCallStatus');
    return updateStatus(data);
}
    


    
