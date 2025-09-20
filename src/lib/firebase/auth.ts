import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  onAuthStateChanged,
} from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, getDocs, query, orderBy, Timestamp } from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { app, firebaseConfig } from './config';
import { initializeApp, deleteApp } from 'firebase/app';

const auth = getAuth(app);
const db = getFirestore(app);

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  createdAt: Timestamp;
}

export async function signUpWithEmail(name: string, email: string, password:string, role: 'user' | 'admin') {
  const tempAppName = `temp-signup-${Date.now()}`;
  const tempApp = initializeApp(firebaseConfig, tempAppName);
  const tempAuth = getAuth(tempApp);

  try {
    const userCredential = await createUserWithEmailAndPassword(tempAuth, email, password);
    const user = userCredential.user;

    await updateProfile(user, { displayName: name });

    const userProfile: Omit<UserProfile, 'uid'> = {
        name,
        email: user.email!,
        role,
        createdAt: Timestamp.now(),
    };
    
    await setDoc(doc(db, 'users', user.uid), userProfile);
    
    return {uid: user.uid, email: user.email, displayName: user.displayName};
  } finally {
    await deleteApp(tempApp);
  }
}


export async function signInWithEmail(email: string, password: string) {
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  return userCredential.user;
}

export async function signOut() {
  await firebaseSignOut(auth);
}

export async function getUserRole(uid: string): Promise<'user' | 'admin' | null> {
  const userDocRef = doc(db, 'users', uid);
  const userDocSnap = await getDoc(userDocRef);

  if (userDocSnap.exists()) {
    const userData = userDocSnap.data();
    return userData.role;
  }
  return null;
}

export async function getAllUsers(): Promise<UserProfile[]> {
  const usersCol = collection(db, 'users');
  const q = query(usersCol, orderBy('createdAt', 'desc'));
  const userSnapshot = await getDocs(q);
  const userList = userSnapshot.docs.map(doc => ({
    uid: doc.id,
    ...doc.data(),
  } as UserProfile));
  return userList;
}

export { auth, type FirebaseUser };
