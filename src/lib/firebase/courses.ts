import {
    getFirestore,
    collection,
    addDoc,
    getDocs,
    doc,
    updateDoc,
    deleteDoc,
    Timestamp,
    query,
    orderBy,
  } from 'firebase/firestore';
  import { app } from './config';
  
  const db = getFirestore(app);
  
  export interface Course {
    id: string;
    title: string;
    description: string;
    videoUrl?: string;
    thumbnailUrl?: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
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
    const courseList = courseSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    } as Course));
    return courseList;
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
  
  // NOTE: This is a placeholder for a real video upload function.
  // In a real app, this would upload to Firebase Storage or a similar service.
  export async function uploadVideo(file: File): Promise<string> {
    console.log(`Uploading video: ${file.name}`);
    // Simulate upload delay
    await new Promise(resolve => setTimeout(resolve, 2000));
    // Use a real, playable sample video URL
    const videoUrl = `http://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4`;
    console.log(`Video available at: ${videoUrl}`);
    return videoUrl;
  }
  