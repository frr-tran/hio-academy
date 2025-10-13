import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  onAuthStateChanged,
} from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, getDocs, query, orderBy, Timestamp, updateDoc } from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { app } from './config';
import { errorEmitter } from './error-emitter';
import { FirestorePermissionError } from './errors';

const auth = getAuth(app);
const db = getFirestore(app);

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: 'user' | 'admin' | 'teacher';
  createdAt: Date;
}

export async function signUpWithEmail(name: string, email: string, password:string, role: 'user' | 'admin' | 'teacher') {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    await updateProfile(user, { displayName: name });

    const userProfileData = {
        name,
        email: user.email!,
        role,
        createdAt: Timestamp.now(),
    };
    
    const userDocRef = doc(db, 'users', user.uid);

    setDoc(userDocRef, userProfileData)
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
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  return userCredential.user;
}

export async function signOut() {
  await firebaseSignOut(auth);
}

export async function getUserRole(uid: string): Promise<'user' | 'admin' | 'teacher' | null> {
  const userDocRef = doc(db, 'users', uid);
  try {
    const userDocSnap = await getDoc(userDocRef);

    if (userDocSnap.exists()) {
      const userData = userDocSnap.data();
      return userData.role;
    }
    console.warn(`User document not found for UID: ${uid}. Defaulting to null role.`);
    return null;
  } catch (err: any) {
    console.error(`Error fetching role for UID: ${uid}`, err);
    if (err.code === 'permission-denied') {
      const permissionError = new FirestorePermissionError({
        path: userDocRef.path,
        operation: 'get',
      });
      errorEmitter.emit('permission-error', permissionError);
      // Instead of re-throwing, which can cause unhandled promise rejections,
      // we can return null and log the error. The UI should handle the null role.
      return null;
    }
    // For other errors, we might still want to return null and not crash the app.
    return null;
  }
}

export async function getAllUsers(): Promise<UserProfile[]> {
  const usersCol = collection(db, 'users');
  const q = query(usersCol, orderBy('createdAt', 'desc'));
  try {
    const userSnapshot = await getDocs(q);
    const userList = userSnapshot.docs.map(doc => {
      const data = doc.data();
      return {
        uid: doc.id,
        ...data,
        createdAt: (data.createdAt as Timestamp).toDate(),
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
      throw err; // re-throw after emitting
    }
    // Re-throw other errors
    throw err;
  }
}

export async function updateUserRole(uid: string, role: 'user' | 'admin' | 'teacher') {
  const userDocRef = doc(db, 'users', uid);
  const roleUpdate = { role };
  try {
    await updateDoc(userDocRef, roleUpdate);
  } catch(serverError: any) {
    const permissionError = new FirestorePermissionError({
        path: userDocRef.path,
        operation: 'update',
        requestResourceData: roleUpdate,
    });
    errorEmitter.emit('permission-error', permissionError);
    throw serverError || new Error('Failed to update user role.');
  }
}

export { auth, type FirebaseUser };
