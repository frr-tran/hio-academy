import {
    getFirestore,
    collection,
    addDoc,
    getDocs,
    doc,
    getDoc,
    updateDoc,
    deleteDoc,
    Timestamp,
    query,
    orderBy,
  } from 'firebase/firestore';
  import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
  import { app } from './config';
  
  const db = getFirestore(app);
  const storage = getStorage(app);
  
  export interface Module {
    title: string;
    description: string;
  }
  
  export interface Course {
    id: string;
    title: string;
    description: string;
    level: 'beginner' | 'intermediate' | 'advanced';
    videoUrl?: string;
    thumbnailUrl?: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    modules: Module[];
    status: 'draft' | 'published';
    isPublic: boolean;
  }
  
  export async function createCourse(courseData: Omit<Course, 'id' | 'createdAt' | 'updatedAt'>) {
    const coursesCol = collection(db, 'courses');
    const docRef = await addDoc(coursesCol, {
      ...courseData,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    return docRef.id;
  }
  
  export async function getAllCourses(): Promise<Course[]> {
    const coursesCol = collection(db, 'courses');
    const q = query(coursesCol, orderBy('createdAt', 'desc'));
    const courseSnapshot = await getDocs(q);
    const courseList = courseSnapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        level: data.level || 'beginner',
        modules: data.modules || [],
        status: data.status || 'draft',
        isPublic: data.isPublic === undefined ? true : data.isPublic,
      } as Course;
    });
    return courseList;
  }

  export async function getCourseById(id: string): Promise<Course | undefined> {
    const courseDocRef = doc(db, 'courses', id);
    const docSnap = await getDoc(courseDocRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        level: data.level || 'beginner',
        modules: data.modules || [],
        status: data.status || 'draft',
        isPublic: data.isPublic === undefined ? true : data.isPublic,
      } as Course;
    } else {
      return undefined;
    }
  }
  
  export async function updateCourse(id: string, courseData: Partial<Omit<Course, 'id' | 'createdAt'>>) {
    const courseDoc = doc(db, 'courses', id);
    await updateDoc(courseDoc, {
        ...courseData,
        updatedAt: Timestamp.now(),
    });
  }
  
  export async function deleteCourse(id: string) {
    const courseDoc = doc(db, 'courses', id);
    await deleteDoc(courseDoc);
  }
  
  export async function uploadVideo(file: File): Promise<string> {
    console.log(`Uploading video: ${file.name}`);
    const storageRef = ref(storage, `course-videos/${Date.now()}-${file.name}`);
    const snapshot = await uploadBytes(storageRef, file);
    const downloadURL = await getDownloadURL(snapshot.ref);
    console.log(`Video available at: ${downloadURL}`);
    return downloadURL;
  }
