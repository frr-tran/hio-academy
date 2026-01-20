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
    onSnapshot,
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

// --- New Signaling Function Wrapper ---
async function callSignalingFunction(action: string, callId: string, payload?: any) {
    ensureFirebaseInitialized();
    const handleSignaling = httpsCallable(functions, 'handleSignaling');
    try {
        const result = await handleSignaling({ action, callId, payload });
        return result.data;
    } catch (error) {
        console.error(`Cloud function 'handleSignaling' failed for action '${action}':`, error);
        throw error;
    }
}

// --- Signaling Logic using Cloud Function ---

export async function createOffer(callId: string, offer: RTCSessionDescriptionInit) {
    return callSignalingFunction('create_offer', callId, offer);
}

export async function createAnswer(callId: string, answer: RTCSessionDescriptionInit) {
    return callSignalingFunction('create_answer', callId, answer);
}

export async function addIceCandidate(callId: string, candidate: RTCIceCandidateInit, type: 'offer' | 'answer') {
    return callSignalingFunction('add_ice_candidate', callId, { candidate, type });
}

export async function hangUp(callId: string) {
    return callSignalingFunction('hang_up', callId);
}

// You can still use onSnapshot for real-time listening on the client side
export function listenToCallDoc(callId: string, callback: (data: any | null) => void) {
    ensureFirebaseInitialized();
    const callDoc = doc(db, 'calls', callId);
    return onSnapshot(callDoc, (snapshot) => {
        if (snapshot.exists()) {
            callback(snapshot.data());
        } else {
            callback(null); // Document has been deleted
        }
    });
}

export function listenToIceCandidates(callId: string, type: 'offer' | 'answer', callback: (candidate: RTCIceCandidateInit) => void) {
    ensureFirebaseInitialized();
    const collectionName = type === 'offer' ? 'offerCandidates' : 'answerCandidates';
    const candidatesCollection = collection(doc(db, 'calls', callId), collectionName);
    return onSnapshot(candidatesCollection, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
                callback(change.doc.data());
            }
        });
    });
}

// --- Existing Appointment Logic (mostly unchanged) ---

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

export async function getAppointmentById(appointmentId: string): Promise<Appointment | null> {
    ensureFirebaseInitialized();
    const appointmentDoc = doc(db, 'appointments', appointmentId);
    try {
        const docSnap = await getDoc(appointmentDoc);
        if (docSnap.exists()) {
            const data = docSnap.data();
            return {
                id: docSnap.id,
                ...data,
                requestedSlot: (data.requestedSlot as Timestamp)?.toDate(),
                createdAt: data.createdAt,
                updatedAt: data.updatedAt,
            } as Appointment;
        }
        return null;
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: appointmentDoc.path,
            operation: 'get',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
}


export async function updateAppointment(appointmentId: string, data: Partial<Omit<Appointment, 'id'>>): Promise<void> {
    ensureFirebaseInitialized();
    console.log(`[CLIENT] updateAppointment called with id: ${appointmentId}, status: ${data.status}`);

    if (data.status === 'approved') {
        const approveFunction = httpsCallable(functions, 'approveAppointmentAndCreateMeetLink');
        console.log(`[CLIENT] Calling 'approveAppointmentAndCreateMeetLink' for appointmentId: ${appointmentId}`);
        await approveFunction({ appointmentId });
    } else if (data.status === 'rejected') {
        const rejectFunction = httpsCallable(functions, 'rejectAppointment');
        console.log(`[CLIENT] Calling 'rejectAppointment' for appointmentId: ${appointmentId}`);
        await rejectFunction({ appointmentId });
    } else {
        console.log(`[CLIENT] Performing direct Firestore update for appointmentId: ${appointmentId}`);
        const appointmentDoc = doc(db, 'appointments', appointmentId);
        const updateData: any = {
            ...data,
            updatedAt: serverTimestamp(),
        };

        try {
            await updateDoc(appointmentDoc, updateData);
             console.log(`[CLIENT] Direct Firestore update successful for appointmentId: ${appointmentId}`);
        } catch (serverError: any) {
             console.error(`[CLIENT] Direct Firestore update FAILED for appointmentId: ${appointmentId}`, serverError);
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
