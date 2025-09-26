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
    where,
    setDoc,
    writeBatch,
  } from 'firebase/firestore';
  import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
  import { app, storage } from './config';

  const db = getFirestore(app);

  export interface Module {
    title: string;
    type: 'text' | 'videoUrl' | 'videoUpload' | 'file';
    content: string; // For 'text' and 'videoUrl'
    fileUrl?: string; // For 'videoUpload' and 'file'
    fileName?: string; // To display the name of the uploaded file
  }

  export interface Course {
    id: string;
    title:string;
    description: string;
    level: 'beginner' | 'intermediate' | 'advanced';
    videoUrl?: string;
    thumbnailUrl?: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    modules: Module[];
    status: 'draft' | 'published';
    isPublic: boolean;
    createdBy: string;
  }
  
  export interface LessonProgress {
    completed: boolean;
    updatedAt: Date;
    progress?: number; // e.g. percentage for videos
    timestamp?: number; // e.g. last video position
  }

  export interface MarkProgressOptions {
    status: 'view' | 'complete' | 'uncomplete';
    progress?: number;
    timestamp?: number;
  }

  export async function createCourse(courseData: Omit<Course, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>, creatorId: string) {
    const coursesCol = collection(db, 'courses');
    const docRef = await addDoc(coursesCol, {
      ...courseData,
      createdBy: creatorId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    return docRef.id;
  }

  export async function getAllCourses(userId?: string, role?: string | null): Promise<Course[]> {
    const coursesCol = collection(db, 'courses');
    
    let q;
    let shouldFilterPublic = true;

    if (role === 'teacher' && userId) {
      q = query(coursesCol, where('createdBy', '==', userId));
      shouldFilterPublic = false;
    } else if (role === 'admin') {
        q = query(coursesCol, orderBy('createdAt', 'desc'));
        shouldFilterPublic = false;
    } else {
      q = query(coursesCol, where('status', '==', 'published'));
    }

    const courseSnapshot = await getDocs(q);
    let courseList = courseSnapshot.docs.map(doc => {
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

    if (shouldFilterPublic) {
      courseList = courseList.filter(course => course.isPublic);
    }
    
    // Sort client-side if not sorted by query
    if (role !== 'admin') {
      courseList.sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
    }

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

  export function uploadVideo(file: File, onProgress: (progress: number) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      console.log(`Uploading video: ${file.name}`);
      const storageRef = ref(storage, `course-videos/${Date.now()}-${file.name}`);
      const uploadTask = uploadBytesResumable(storageRef, file);

      uploadTask.on('state_changed',
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          console.log('Upload is ' + progress + '% done');
          onProgress(progress);
        },
        (error) => {
          console.error("Upload failed:", error);
          reject(error);
        },
        () => {
          getDownloadURL(uploadTask.snapshot.ref).then((downloadURL) => {
            console.log(`Video available at: ${downloadURL}`);
            resolve(downloadURL);
          });
        }
      );
    });
  }

  export function uploadModuleFile(file: File, onProgress: (progress: number) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      console.log(`Uploading module file: ${file.name}`);
      const storageRef = ref(storage, `module-files/${Date.now()}-${file.name}`);
      const uploadTask = uploadBytesResumable(storageRef, file);

      uploadTask.on('state_changed',
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          onProgress(progress);
        },
        (error) => {
          console.error("Upload failed:", error);
          reject(error);
        },
        () => {
          getDownloadURL(uploadTask.snapshot.ref).then((downloadURL) => {
            console.log(`File available at: ${downloadURL}`);
            resolve(downloadURL);
          });
        }
      );
    });
  }

  export async function enrollInCourse(userId: string, courseId: string): Promise<void> {
    const enrollmentRef = doc(db, 'users', userId, 'enrollments', courseId);
    await setDoc(enrollmentRef, {
      courseId,
      enrolledAt: Timestamp.now(),
    });
  }

  export async function withdrawFromCourse(userId: string, courseId: string): Promise<void> {
    const enrollmentRef = doc(db, 'users', userId, 'enrollments', courseId);
    await deleteDoc(enrollmentRef);
  }
  
  export async function checkEnrollment(userId: string, courseId: string): Promise<boolean> {
    const enrollmentRef = doc(db, 'users', userId, 'enrollments', courseId);
    const docSnap = await getDoc(enrollmentRef);
    return docSnap.exists();
  }
  
  export async function getUserEnrolledCourses(userId: string): Promise<string[]> {
    const enrollmentsCol = collection(db, 'users', userId, 'enrollments');
    const snapshot = await getDocs(enrollmentsCol);
    return snapshot.docs.map(doc => doc.id);
  }

  export async function getLessonProgressForCourse(userId: string, courseId: string): Promise<Map<string, LessonProgress>> {
    const progressMap = new Map<string, LessonProgress>();
    const progressCol = collection(db, 'progress');
    const q = query(progressCol, where('userId', '==', userId), where('courseId', '==', courseId));
    
    const querySnapshot = await getDocs(q);
    querySnapshot.forEach((doc) => {
        const data = doc.data();
        progressMap.set(doc.id, {
            completed: data.completed,
            updatedAt: (data.updatedAt as Timestamp).toDate(),
            progress: data.progress,
            timestamp: data.timestamp,
        });
    });

    return progressMap;
  }

  export async function markLessonProgress(userId: string, courseId: string, moduleId: string, options: MarkProgressOptions): Promise<void> {
    const lessonId = `${courseId}_${moduleId}`;
    const progressDocRef = doc(db, 'progress', lessonId);
    
    const docSnap = await getDoc(progressDocRef);
    const existingData = docSnap.exists() ? docSnap.data() : {};

    const updateData: any = {
        userId,
        courseId,
        updatedAt: Timestamp.now(),
    };
    
    if (options.status === 'complete' || options.status === 'uncomplete') {
        updateData.completed = (options.status === 'complete');
    } else if (options.status === 'view') {
        // Don't overwrite a 'completed' status with a 'view'
        if (existingData.completed) {
            return;
        }
        updateData.completed = false;
    }

    if (options.progress !== undefined) {
        updateData.progress = options.progress;
    }
    if (options.timestamp !== undefined) {
        updateData.timestamp = options.timestamp;
    }

    await setDoc(progressDocRef, updateData, { merge: true });
}
