'use client';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, getDocs, query, orderBy, Timestamp, updateDoc, Firestore, serverTimestamp } from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { initializeFirebase } from './index';
import { errorEmitter } from './error-emitter';
import { FirestorePermissionError } from './errors';

let auth: Auth;
let db: Firestore;

// Call this to initialize the services
function ensureFirebaseInitialized() {
  if (!auth || !db) {
    const services = initializeFirebase();
    auth = services.auth;
    db = services.firestore;
  }
}

export type Role = 'user' | 'admin' | 'teacher';

export interface ActiveLearningPathState {
    pathId: string;
    status: 'suggested' | 'accepted' | 'declined';
    suggestedAt: Timestamp;
}
export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
  onboardingCompleted?: boolean;
  ageRange?: 'under-25' | '25-35' | 'over-35';
  experience?: 'under-1' | '1-2' | '3' | 'over-3';
  profession?: 'nursing' | 'companion' | 'nanny' | 'doctor' | 'other';
  activeLearningPath?: ActiveLearningPathState | null;
  pendingRole?: 'teacher' | null;
}

export async function signUpWithEmail(name: string, email: string, password: string, role: Role) {
    ensureFirebaseInitialized();
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    await updateProfile(user, { displayName: name });

    const userProfileData: any = {
        name,
        email: user.email!,
        role: 'user', // Always default to user role on sign up
        createdAt: Timestamp.now(),
        onboardingCompleted: false,
    };

    // If they select 'teacher', mark it as a pending role
    if (role === 'teacher') {
        userProfileData.pendingRole = 'teacher';
    }
    
    const userDocRef = doc(db, 'users', user.uid);

    await setDoc(userDocRef, userProfileData)
      .catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: userDocRef.path,
          operation: 'create',
          requestResourceData: userProfileData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to create user profile.');
      });
    
    return {uid: user.uid, email: user.email, displayName: user.displayName};
}


export async function signInWithEmail(email: string, password: string) {
  ensureFirebaseInitialized();
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  return userCredential.user;
}

export async function signInWithGoogle() {
  ensureFirebaseInitialized();
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  const user = result.user;

  // Check if user exists in Firestore
  const userDocRef = doc(db, 'users', user.uid);
  const docSnap = await getDoc(userDocRef);

  if (!docSnap.exists()) {
    // New user, create a profile
    const userProfileData = {
      name: user.displayName!,
      email: user.email!,
      role: 'user', // Default role for Google sign-in
      createdAt: Timestamp.now(),
      onboardingCompleted: false,
    };
    
    await setDoc(userDocRef, userProfileData)
      .catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: userDocRef.path,
          operation: 'create',
          requestResourceData: userProfileData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to create user profile via Google.');
      });
  }
  
  return user;
}

export async function signOut() {
  ensureFirebaseInitialized();
  await firebaseSignOut(auth);
}

// Always resolve to 'user' | 'admin' | 'teacher' | null; never throw.
export async function getUserRole(uid?: string): Promise<Role | null> {
  ensureFirebaseInitialized();
  try {
    if (!uid) return null;

    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;

    const role = snap.data()?.role as unknown;

    if (role === 'admin' || role === 'teacher' || role === 'user') {
      return role;
    }

    console.warn('Invalid role value in Firestore for user:', uid, role);
    return null;
  } catch (e) {
    console.error('getUserRole error:', e);
    return null;
  }
}

export async function getAllUsers(): Promise<UserProfile[]> {
  ensureFirebaseInitialized();
  const usersCol = collection(db, 'users');
  const q = query(usersCol, orderBy('createdAt', 'desc'));
  try {
    const userSnapshot = await getDocs(q);
    const userList = userSnapshot.docs.map(doc => {
      const data = doc.data();
      return {
        uid: doc.id,
        name: data.name,
        email: data.email,
        role: data.role,
        createdAt: (data.createdAt as Timestamp).toDate(),
        pendingRole: data.pendingRole || null,
      } as UserProfile;
    });
    return userList;
  } catch (err: any) {
    if (err.code === 'permission-denied') {
      const permissionError = new FirestorePermissionError({
        path: usersCol.path,
        operation: 'list',
      });
      errorEmitter.emit('permission-error', permissionError);
    }
    // Re-throw other errors
    throw err;
  }
}

export function updateUserRole(uid: string, role: Role) {
  ensureFirebaseInitialized();
  const userDocRef = doc(db, 'users', uid);
  const roleUpdate: { role: Role, pendingRole?: 'teacher' | null } = { role };

  // If setting role to teacher, clear the pending request
  if (role === 'teacher') {
    roleUpdate.pendingRole = null;
  }
  
  return updateDoc(userDocRef, roleUpdate)
    .catch(async (serverError) => {
      const permissionError = new FirestorePermissionError({
          path: userDocRef.path,
          operation: 'update',
          requestResourceData: roleUpdate,
      });
      errorEmitter.emit('permission-error', permissionError);
      throw serverError || new Error('Failed to update user role.');
  });
}

export async function getUserOnboardingStatus(uid: string): Promise<boolean> {
    ensureFirebaseInitialized();
    const userDocRef = doc(db, 'users', uid);
    const docSnap = await getDoc(userDocRef);
    if (docSnap.exists()) {
        return docSnap.data()?.onboardingCompleted || false;
    }
    return false;
}

export interface OnboardingData {
    ageRange: 'under-25' | '25-35' | 'over-35';
    experience: 'under-1' | '1-2' | '3' | 'over-3';
    profession: 'nursing' | 'companion' | 'nanny' | 'doctor' | 'other';
}

export function updateUserOnboarding(uid: string, data: OnboardingData) {
    ensureFirebaseInitialized();
    const userDocRef = doc(db, 'users', uid);
    const onboardingUpdate = {
        ...data,
        onboardingCompleted: true,
    };
    return updateDoc(userDocRef, onboardingUpdate)
        .catch(async (serverError) => {
            const permissionError = new FirestorePermissionError({
                path: userDocRef.path,
                operation: 'update',
                requestResourceData: onboardingUpdate,
            });
            errorEmitter.emit('permission-error', permissionError);
            throw serverError || new Error('Failed to update onboarding data.');
        });
}

export async function updateUserActiveLearningPath(
    userId: string, 
    pathInfo: { pathId: string; status: 'suggested' | 'declined' | 'accepted' }
): Promise<void> {
  ensureFirebaseInitialized();
  const userDocRef = doc(db, 'users', userId);
  
  const updateData = {
    activeLearningPath: {
        ...pathInfo,
        suggestedAt: serverTimestamp(),
    }
  };

  try {
    await updateDoc(userDocRef, updateData);
  } catch (serverError: any) {
    const permissionError = new FirestorePermissionError({
        path: userDocRef.path,
        operation: 'update',
        requestResourceData: { activeLearningPath: pathInfo },
    });
    errorEmitter.emit('permission-error', permissionError);
    throw serverError;
  }
}


export { type FirebaseUser };
