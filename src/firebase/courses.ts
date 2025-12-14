
'use client';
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
    increment,
    getCountFromServer,
    runTransaction,
    Firestore,
    serverTimestamp,
    limit,
    collectionGroup,
  } from 'firebase/firestore';
  import { getStorage, ref, uploadBytesResumable, getDownloadURL, FirebaseStorage } from "firebase/storage";
  import { getFunctions, httpsCallable, Functions } from 'firebase/functions'; // Import functions for calling the callable
  import { initializeFirebase } from '@/firebase';
  import { slugify } from '@/lib/utils';
  import { errorEmitter } from './error-emitter';
  import { FirestorePermissionError } from './errors';
import { UserProfile } from './auth';
import { createNotification } from './notifications';

let db: Firestore;
let storage: FirebaseStorage;
let functionsInstance: Functions;

function ensureFirebaseInitialized() {
  if (!db || !storage || !functionsInstance) {
    const services = initializeFirebase();
    db = services.firestore;
    storage = services.storage;
    functionsInstance = getFunctions(services.firebaseApp);
  }
}

  export interface Module {
    title: string | { vi: string, en: string };
    type: 'text' | 'videoUrl' | 'videoUpload' | 'file';
    content: string; // For 'text'
    transcript: { vi: string, en: string } | string | null;
    fileUrl: string | null; // For 'videoUrl', 'videoUpload', and 'file'
    fileName: string | null; // To display the name of the uploaded file
  }

  export interface Course {
    id: string;
    title: string | { vi: string, en: string };
    description: string | { vi: string, en: string };
    level: 'beginner' | 'intermediate' | 'advanced';
    videoUrl?: string | null;
    thumbnailUrl?: string | null;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    modules: Module[];
    status: 'draft' | 'published';
    isPublic: boolean;
    createdBy: string;
    averageRating?: number;
    ratingCount?: number;
    enrollmentCount?: number;
  }
  
  export interface Rating {
      userId: string;
      value: number;
      comment?: string;
      updatedAt: Timestamp;
  }

  export interface RatingWithUser extends Rating {
    userName: string;
    userAvatar: string;
  }

  export interface LessonProgress {
    userId: string;
    courseId: string;
    lessonId: string;
    completed: boolean;
    updatedAt: Date;
    progress?: number;
    videoTimestamp?: number;
    quizScore?: number;
    summary?: {
        vi?: string;
        en?: string;
    };
  }

  export type ProgressStatus = 'view' | 'complete' | 'incomplete';

  export interface CertificateData {
    id: string;
    userId: string;
    courseId: string;
    courseTitle: string | { vi: string; en: string };
    userName: string;
    completionDate: Timestamp;
    congratulatoryMessage: string | { en: string; vi: string };
    createdAt: Timestamp;
    certificateImageUrl: string | null;
    storagePath?: string;
  }

  export interface Comment {
    id: string;
    content: string;
    userId: string;
    userName: string;
    courseId: string;
    lessonSlug: string | null;
    lessonId?: string | null; // legacy field, optional
    parentId: string | null;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    replyToUserId?: string | null;
    replyToUserName?: string | null;
  }
  
  export interface CommentWithUserAndReplies extends Comment {
    replies: CommentWithUserAndReplies[];
  }


  export async function createCourse(courseData: Omit<Course, 'id' | 'createdAt' | 'updatedAt'>) {
    ensureFirebaseInitialized();
    const coursesCol = collection(db, 'courses');
    const newCourseData = {
      ...courseData,
      videoUrl: courseData.videoUrl || null,
      thumbnailUrl: courseData.thumbnailUrl || null,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      averageRating: 0,
      ratingCount: 0,
    };

    return addDoc(coursesCol, newCourseData)
      .then(docRef => docRef.id)
      .catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
          path: coursesCol.path,
          operation: 'create',
          requestResourceData: newCourseData,
        });
        errorEmitter.emit('permission-error', permissionError);
        // Re-throw to allow the caller to handle the failed promise
        throw serverError || new Error('Failed to create course.');
      });
  }

  export async function getAllCourses(userId?: string, role?: string | null): Promise<Course[]> {
    ensureFirebaseInitialized();
    const coursesCol = collection(db, 'courses');
    let q;
    try {
        const r = (role ?? '').toLowerCase();
        
        if (r === 'admin') {
            q = query(coursesCol, orderBy('updatedAt', 'desc'));
        } else if (r === 'teacher' && userId) {
            // This now correctly fetches ALL courses for a teacher, including drafts.
            // And also public/published courses from others. This logic is used in course management list.
            const allCourses = await getDocs(query(coursesCol, orderBy('updatedAt', 'desc')));
            const courseList = allCourses.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course));
            return courseList.filter(c => c.createdBy === userId || (c.isPublic && c.status === 'published'));
        }
        else {
            // Regular users only see published and public courses
            q = query(coursesCol, 
                where('isPublic', '==', true), 
                where('status', '==', 'published'),
                orderBy('updatedAt', 'desc')
            );
        }

        const courseSnapshot = await getDocs(q);
        let courseList = courseSnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                createdAt: data.createdAt as Timestamp,
                updatedAt: data.updatedAt as Timestamp,
                level: data.level || 'beginner',
                modules: data.modules || [],
                status: data.status || 'draft',
                isPublic: data.isPublic === undefined ? true : data.isPublic,
            } as Course;
        });
        
        return courseList;
    } catch (err: any) {
        if (err.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: coursesCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        // Re-throw other errors
        throw err;
    }
  }

  export async function getTeacherCourses(teacherId: string): Promise<Course[]> {
    ensureFirebaseInitialized();
    const coursesCol = collection(db, 'courses');
    const q = query(coursesCol, where('createdBy', '==', teacherId), orderBy('updatedAt', 'desc'));
    try {
      const courseSnapshot = await getDocs(q);
      return courseSnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          createdAt: data.createdAt as Timestamp,
          updatedAt: data.updatedAt as Timestamp,
        } as Course;
      });
    } catch (err: any) {
      if (err.code === 'permission-denied') {
        const permissionError = new FirestorePermissionError({
          path: coursesCol.path,
          operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
      throw err;
    }
  }

  export async function getCourseById(id: string): Promise<Course | undefined> {
    ensureFirebaseInitialized();
    const courseDocRef = doc(db, 'courses', id);
    try {
      const docSnap = await getDoc(courseDocRef);

      if (docSnap.exists()) {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          createdAt: data.createdAt as Timestamp,
          updatedAt: data.updatedAt as Timestamp,
          level: data.level || 'beginner',
          modules: data.modules || [],
          status: data.status || 'draft',
          isPublic: data.isPublic === undefined ? true : data.isPublic,
        } as Course;
      } else {
        return undefined;
      }
    } catch (err: any) {
      if (err.code === 'permission-denied') {
        const permissionError = new FirestorePermissionError({
          path: courseDocRef.path,
          operation: 'get',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
      throw err;
    }
  }

  export async function updateCourse(id: string, courseData: Partial<Omit<Course, 'id' | 'createdAt' | 'updatedAt'>>) {
    ensureFirebaseInitialized();
    const courseDoc = doc(db, 'courses', id);
    const updateData: any = {
        ...courseData,
        updatedAt: Timestamp.now(),
    };
    
    // Ensure createdBy is not part of the update payload
    if ('createdBy' in updateData) {
      delete updateData.createdBy;
    }


    try {
        await updateDoc(courseDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: courseDoc.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to update course.');
    }
  }

  export function deleteCourse(id: string) {
    ensureFirebaseInitialized();
    const courseDoc = doc(db, 'courses', id);
    deleteDoc(courseDoc)
      .catch(async (serverError) => {
          const permissionError = new FirestorePermissionError({
              path: courseDoc.path,
              operation: 'delete',
          });
          errorEmitter.emit('permission-error', permissionError);
          throw serverError || new Error('Failed to delete course.');
      });
  }

  export function uploadVideo(file: File, onProgress: (progress: number) => void): Promise<string> {
    ensureFirebaseInitialized();
    return new Promise((resolve, reject) => {
      const storagePath = `course-videos/${Date.now()}-${file.name}`;
      const storageRef = ref(storage, storagePath);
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
        async () => {
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(downloadURL); 
        }
      );
    });
  }

  export function uploadThumbnail(file: File, onProgress: (progress: number) => void): Promise<string> {
    ensureFirebaseInitialized();
    return new Promise((resolve, reject) => {
      const storagePath = `course-thumbnails/${Date.now()}-${file.name}`;
      const storageRef = ref(storage, storagePath);
      const uploadTask = uploadBytesResumable(storageRef, file);
  
      uploadTask.on('state_changed',
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          onProgress(progress);
        },
        (error) => {
          console.error("Thumbnail upload failed:", error);
          reject(error);
        },
        async () => {
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(downloadURL);
        }
      );
    });
  }

  export function uploadModuleFile(file: File, onProgress: (progress: number) => void): Promise<string> {
    ensureFirebaseInitialized();
    return new Promise((resolve, reject) => {
      const storagePath = `module-files/${Date.now()}-${file.name}`;
      const storageRef = ref(storage, storagePath);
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
        async () => {
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(downloadURL);
        }
      );
    });
  }

  export async function enrollInCourse(userId: string, courseId: string): Promise<void> {
    ensureFirebaseInitialized();
    const batch = writeBatch(db);
  
    const enrollmentRef = doc(db, 'users', userId, 'enrollments', courseId);
    const userEnrollmentData = {
      courseId,
      enrolledAt: Timestamp.now(),
    };
    batch.set(enrollmentRef, userEnrollmentData);
  
    const courseEnrollmentRef = doc(db, 'courses', courseId, 'enrollments', userId);
    const courseEnrollmentData = {
      userId,
      enrolledAt: Timestamp.now(),
    };
    batch.set(courseEnrollmentRef, courseEnrollmentData);
  
    return batch.commit()
      .catch(async (serverError) => {
        // Since this is a batch, we can't easily know which write failed.
        // We will emit two potential errors. The dev overlay will show the one that is correct.
        const userPermissionError = new FirestorePermissionError({
          path: enrollmentRef.path,
          operation: 'create',
          requestResourceData: userEnrollmentData,
        });
        errorEmitter.emit('permission-error', userPermissionError);

        const coursePermissionError = new FirestorePermissionError({
            path: courseEnrollmentRef.path,
            operation: 'create',
            requestResourceData: courseEnrollmentData,
        });
        errorEmitter.emit('permission-error', coursePermissionError);
        
        throw serverError || new Error('Failed to enroll in course.');
      });
  }
  
  export async function withdrawFromCourse(userId: string, courseId: string): Promise<void> {
    ensureFirebaseInitialized();
    const batch = writeBatch(db);
  
    const enrollmentRef = doc(db, 'users', userId, 'enrollments', courseId);
    batch.delete(enrollmentRef);
  
    const courseEnrollmentRef = doc(db, 'courses', courseId, 'enrollments', userId);
    batch.delete(courseEnrollmentRef);
  
    return batch.commit()
      .catch(async (serverError) => {
        const userPermissionError = new FirestorePermissionError({
          path: enrollmentRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', userPermissionError);
  
        const coursePermissionError = new FirestorePermissionError({
          path: courseEnrollmentRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', coursePermissionError);
  
        throw serverError || new Error('Failed to withdraw from course.');
      });
  }
  
  export async function checkEnrollment(userId: string, courseId: string): Promise<boolean> {
    ensureFirebaseInitialized();
    const enrollmentRef = doc(db, 'users', userId, 'enrollments', courseId);
    try {
        const docSnap = await getDoc(enrollmentRef);
        return docSnap.exists();
    } catch(err: any) {
        if (err.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: enrollmentRef.path,
                operation: 'get',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw err;
    }
  }
  
  export async function getUserEnrolledCourses(userId: string): Promise<string[]> {
    ensureFirebaseInitialized();
    const enrollmentsCol = collection(db, 'users', userId, 'enrollments');
    try {
        const snapshot = await getDocs(enrollmentsCol);
        return snapshot.docs.map(doc => doc.id);
    } catch(err: any) {
        if (err.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: enrollmentsCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw err;
    }
  }

export async function getLessonProgressForCourse(userId: string, courseId: string): Promise<Map<string, LessonProgress>> {
    ensureFirebaseInitialized();
    const progressMap = new Map<string, LessonProgress>();
    const progressCol = collection(db, 'progress');
    const q = query(progressCol, where('userId', '==', userId), where('courseId', '==', courseId));

    try {
        const querySnapshot = await getDocs(q);
        querySnapshot.forEach((d) => {
            const data = d.data() as Omit<LessonProgress, 'updatedAt'> & { updatedAt: Timestamp };
            // The key for the map on the client side should be just `${courseId}_${lessonId}` for simplicity.
            const clientKey = `${courseId}_${data.lessonId}`;

            progressMap.set(clientKey, {
                userId: data.userId,
                courseId: data.courseId,
                lessonId: data.lessonId,
                completed: !!data.completed,
                updatedAt: data.updatedAt.toDate(),
                progress: data.progress,
                videoTimestamp: data.videoTimestamp,
                summary: data.summary,
            });
        });
    } catch (err: any) {
        if (err.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: progressCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw err;
    }

    return progressMap;
}

export async function markLessonProgress(
    userId: string,
    courseId: string,
    lessonSlug: string,
    status: ProgressStatus,
    payload: { videoTimestamp?: number; summary?: { [key: string]: string } } = {}
) {
    ensureFirebaseInitialized();
    // Use a composite key for the document ID for efficient lookups.
    const progressDocId = `${userId}_${courseId}_${lessonSlug}`;
    const progressDocRef = doc(db, 'progress', progressDocId);

    const data: any = {
        userId,
        courseId,
        lessonId: lessonSlug,
        updatedAt: serverTimestamp(),
    };

    if (payload.videoTimestamp) data.videoTimestamp = payload.videoTimestamp;
    if (payload.summary) data.summary = payload.summary;

    if (status === 'complete') {
        data.completed = true;
    } else if (status === 'incomplete') {
        data.completed = false;
    }
    // If status is 'view', 'completed' will be set to false on creation,
    // or left as-is on update.

    try {
        // Use setDoc with merge: true for a single, efficient write operation.
        // This creates the doc if it doesn't exist, or merges data if it does.
        await setDoc(progressDocRef, data, { merge: true });
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: progressDocRef.path,
            operation: 'write', // 'set' with merge is a 'write' operation
            requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to mark lesson progress.');
    }
}


export async function getCertificate(userId: string, courseId: string): Promise<CertificateData | null> {
    ensureFirebaseInitialized();
    const certRef = doc(db, 'users', userId, 'certificates', courseId);
    
    try {
        const docSnap = await getDoc(certRef);
        if (docSnap.exists()) {
            const data = docSnap.data();
            return {
                id: docSnap.id,
                ...data,
                // Ensure Timestamps are converted to client-side Timestamps
                completionDate: data.completionDate as Timestamp,
                createdAt: data.createdAt as Timestamp,
            } as CertificateData;
        }

        // Fallback to check the old top-level collection
        const oldCertRef = doc(db, 'certificates', `${userId}_${courseId}`);
        const oldDocSnap = await getDoc(oldCertRef);
        if (oldDocSnap.exists()) {
            const data = oldDocSnap.data();
            return {
                id: oldDocSnap.id,
                ...data,
                completionDate: data.completionDate as Timestamp,
                createdAt: data.createdAt as Timestamp,
            } as CertificateData;
        }

        return null;
    } catch (err: any) {
        console.error('[getCertificate error]', err);
        // Avoid throwing permission error overlay for simple "not found" cases
        if (err.code === 'permission-denied') {
             errorEmitter.emit('permission-error', new FirestorePermissionError({
                path: certRef.path,
                operation: 'get',
            }));
        }
        return null;
    }
}

export async function getUserCertificates(userId: string): Promise<CertificateData[]> {
  ensureFirebaseInitialized();
  const getMyCertificatesCallable = httpsCallable(functionsInstance, 'getMyCertificates');

  try {
    console.log(`[Client] Calling 'getMyCertificates' for user: ${userId}`);
    const result = await getMyCertificatesCallable({});
    const data = result.data as { certificates?: any[] };

    if (!data.certificates) {
      console.warn("[Client] 'getMyCertificates' callable returned no 'certificates' array.");
      return [];
    }

    // The data from the callable function will have dates as ISO strings.
    // We need to convert them back to Firestore Timestamps for consistency on the client.
    return data.certificates.map((cert: any) => ({
      ...cert,
      completionDate: Timestamp.fromDate(new Date(cert.completionDate)),
      createdAt: Timestamp.fromDate(new Date(cert.createdAt)),
    }));
  } catch (error) {
    console.error("[Client] Error calling 'getMyCertificates' function:", error);
    // You might want to re-throw the error or handle it gracefully
    throw error;
  }
}




export async function saveCertificate(userId: string, courseId: string, certificateData: Partial<Omit<CertificateData, 'id' | 'createdAt'>>): Promise<string> {
  ensureFirebaseInitialized();
  // We will now write to the top-level 'certificates' collection.
  const docId = `${userId}_${courseId}`;
  const certRef = doc(db, 'certificates', docId);
  
  const dataToSave: any = {
    ...certificateData,
    userId: userId,
    courseId: courseId,
  };

  const docSnap = await getDoc(certRef).catch(() => null);
  if (!docSnap || !docSnap.exists()) {
    dataToSave.createdAt = serverTimestamp();
    // Ensure completionDate is set on creation if not provided
    if (!dataToSave.completionDate) {
        dataToSave.completionDate = serverTimestamp();
    }
  } else {
    // This field should ideally be called 'updatedAt' but we'll stick to 'createdAt'
    // to avoid schema changes for now, and just update the timestamp.
    dataToSave.createdAt = serverTimestamp();
  }

  return setDoc(certRef, dataToSave, { merge: true })
    .then(() => docId)
    .catch(async (serverError) => {
      // The client no longer writes directly, but we keep this for legacy or admin actions.
      const permissionError = new FirestorePermissionError({
        path: certRef.path,
        operation: 'write', // create or update
        requestResourceData: dataToSave,
      });
      errorEmitter.emit('permission-error', permissionError);
      throw serverError || new Error('Failed to save certificate.');
    });
}

export interface CourseWithProgress extends Course {
    progress: number;
    lastViewedLessonSlug?: string;
    lastViewedAt?: Date;
}
  
export async function getEnrolledCoursesWithProgress(userId: string): Promise<CourseWithProgress[]> {
    ensureFirebaseInitialized();
    const enrolledCourseIds = await getUserEnrolledCourses(userId);
    if (enrolledCourseIds.length === 0) {
      return [];
    }
  
    const progressCol = collection(db, 'progress');
    const progressQuery = query(progressCol, where('userId', '==', userId));
    const progressSnapshot = await getDocs(progressQuery);
    const allUserProgressDocs = progressSnapshot.docs.map(d => {
        const data = d.data();
        return {
            ...data,
            updatedAt: (data.updatedAt as Timestamp).toDate(),
        } as LessonProgress;
    });
  
    const coursesCol = collection(db, 'courses');
    const coursesQuery = query(coursesCol, where('__name__', 'in', enrolledCourseIds));
    const coursesSnapshot = await getDocs(coursesQuery);
  
    const enrolledCourses = coursesSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    } as Course));

    const ratingDetailsPromises = enrolledCourses.map(course => getCourseRatingDetails(course.id));
    const ratingDetails = await Promise.all(ratingDetailsPromises);

    const ratingMap = new Map<string, { averageRating: number; ratingCount: number }>();
    enrolledCourses.forEach((course, index) => {
      ratingMap.set(course.id, ratingDetails[index]);
    });
  
    const coursesWithProgress = enrolledCourses.map(course => {
        const courseProgressDocs = allUserProgressDocs.filter(p => p.courseId === course.id);
        const completedCount = courseProgressDocs.filter(p => p.completed).length;
        const totalModules = course.modules.length;
        const progressPercentage = totalModules > 0 ? (completedCount / totalModules) * 100 : (courseProgressDocs.length > 0 ? 100 : 0);

        let lastViewedLessonSlug: string | undefined = undefined;
        let lastViewedAt: Date | undefined = undefined;

        if (courseProgressDocs.length > 0) {
            const mostRecentProgress = courseProgressDocs.reduce((latest, current) => {
                return latest.updatedAt > current.updatedAt ? latest : current;
            });
            lastViewedLessonSlug = mostRecentProgress.lessonId;
            lastViewedAt = mostRecentProgress.updatedAt;
        } else if (course.modules.length > 0) {
            const firstModuleTitleVi = typeof course.modules[0].title === 'object' ? (course.modules[0].title as any).vi : (course.modules[0].title || '');
            lastViewedLessonSlug = slugify(firstModuleTitleVi);
        }
        
        const ratings = ratingMap.get(course.id) || { averageRating: 0, ratingCount: 0 };

        return {
            ...course,
            progress: progressPercentage,
            lastViewedLessonSlug,
            lastViewedAt,
            averageRating: ratings.averageRating,
            ratingCount: ratings.ratingCount,
        };
    });
  
    return coursesWithProgress;
  }
  
  export async function getStudentProgressForCourse(courseId: string, studentId: string): Promise<number> {
    ensureFirebaseInitialized();
    try {
      const course = await getCourseById(courseId);
      if (!course || course.modules.length === 0) {
        return 0;
      }
      const progressMap = await getLessonProgressForCourse(studentId, courseId);
      const completedCount = Array.from(progressMap.values()).filter(p => p.completed).length;
      return (completedCount / course.modules.length) * 100;
    } catch (error) {
      console.error(`Error getting progress for student ${studentId} in course ${courseId}:`, error);
      return 0;
    }
  }

  export async function getEnrolledUsersForCourse(courseId: string): Promise<(UserProfile & { enrolledAt: Date, progress: number })[]> {
      ensureFirebaseInitialized();
      const enrollmentsCol = collection(db, 'courses', courseId, 'enrollments');
      const snapshot = await getDocs(enrollmentsCol);
      const userIds = snapshot.docs.map(doc => doc.id);
    
      if (userIds.length === 0) {
        return [];
      }
    
      // Get all user profiles
      const usersCol = collection(db, 'users');
      const usersQuery = query(usersCol, where('__name__', 'in', userIds));
      const usersSnapshot = await getDocs(usersQuery);
      const usersData: Record<string, UserProfile> = {};
      usersSnapshot.docs.forEach(doc => {
        usersData[doc.id] = { uid: doc.id, ...doc.data() } as UserProfile
      });
  
      // Get all progress data for this course
      const progressCol = collection(db, 'progress');
      const progressQuery = query(progressCol, where('courseId', '==', courseId));
      const progressSnapshot = await getDocs(progressQuery);
      const progressData: Map<string, LessonProgress[]> = new Map();
      progressSnapshot.docs.forEach(doc => {
          const p = doc.data() as LessonProgress;
          if (!progressData.has(p.userId)) {
              progressData.set(p.userId, []);
          }
          progressData.get(p.userId)!.push(p);
      });
  
      const course = await getCourseById(courseId);
      const totalModules = course?.modules.length ?? 0;
  
      const enrollmentDates = new Map(snapshot.docs.map(doc => [doc.id, (doc.data().enrolledAt as Timestamp).toDate()]));
      
      return userIds.map(uid => {
        const user = usersData[uid];
        const enrolledAt = enrollmentDates.get(uid);
        
        let userProgress = 0;
        if (totalModules > 0) {
            const userProgressDocs = progressData.get(uid) || [];
            const completedCount = userProgressDocs.filter(p => p.completed).length;
            userProgress = (completedCount / totalModules) * 100;
        }
  
        return {
          ...user,
          createdAt: (user.createdAt as unknown as Timestamp).toDate(),
          enrolledAt: enrolledAt || new Date(),
          progress: userProgress,
        };
      }).filter(user => user.uid); // Filter out any potential mismatches
    }

export async function getEnrollmentCountForCourse(courseId: string): Promise<number> {
    ensureFirebaseInitialized();
    try {
        const enrollmentsCol = collection(db, 'courses', courseId, 'enrollments');
        const snapshot = await getCountFromServer(enrollmentsCol);
        return snapshot.data().count;
    } catch(err: any) {
        if (err.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: `courses/${courseId}/enrollments`,
                operation: 'list', // getCountFromServer is like a list operation
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        console.error(`Could not get enrollment count for course ${courseId}:`, err);
        return 0; // Return 0 if there's an error
    }
}
    
export async function rateCourse(userId: string, courseId: string, value: number, comment?: string) {
    ensureFirebaseInitialized();
    const ratingRef = doc(db, 'courses', courseId, 'ratings', userId);
    const data: Omit<Rating, 'updatedAt'> & { updatedAt: Timestamp } = {
      userId: userId,
      value: Number(value),
      updatedAt: Timestamp.now(),
    };

    if (comment) {
      data.comment = comment;
    }
  
    return setDoc(ratingRef, data, { merge: true }).catch(async (serverError) => {
      const permissionError = new FirestorePermissionError({
        path: ratingRef.path,
        operation: 'create', // or update
        requestResourceData: data,
      });
      errorEmitter.emit('permission-error', permissionError);
      throw serverError || new Error('Failed to submit rating.');
    });
  }

export async function getUserRatingForCourse(userId: string, courseId: string): Promise<Omit<Rating, 'userId' | 'updatedAt'> | null> {
    ensureFirebaseInitialized();
    const ratingRef = doc(db, "courses", courseId, "ratings", userId);
    try {
        const docSnap = await getDoc(ratingRef);
        if (docSnap.exists()) {
            const data = docSnap.data();
            return {
                value: data.value as number,
                comment: data.comment as string | undefined,
            };
        }
        return null;
    } catch (err: any) {
        // Don't throw permission error overlay if user just hasn't rated yet
        if (err.code !== 'permission-denied') {
             console.error("Could not get user rating:", err);
        }
        return null;
    }
}

// New function to get all ratings for a course and calculate the average
export async function getCourseRatingDetails(courseId: string): Promise<{ averageRating: number; ratingCount: number }> {
    ensureFirebaseInitialized();
    const ratingsCol = collection(db, 'courses', courseId, 'ratings');
    try {
        const snapshot = await getDocs(ratingsCol);
        if (snapshot.empty) {
            return { averageRating: 0, ratingCount: 0 };
        }
        
        let sum = 0;
        let count = 0;
        snapshot.forEach(doc => {
            const data = doc.data() as Rating;
            if (typeof data.value === 'number') {
                sum += data.value;
                count++;
            }
        });

        return {
            averageRating: count > 0 ? sum / count : 0,
            ratingCount: count
        };
    } catch (err: any) {
        if (err.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: ratingsCol.path,
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        console.error(`Could not get ratings for course ${courseId}:`, err);
        return { averageRating: 0, ratingCount: 0 }; // Return 0 on error
    }
}


export async function getAllRatingsForCourse(courseId: string): Promise<RatingWithUser[]> {
    ensureFirebaseInitialized();
    const ratingsCol = collection(db, 'courses', courseId, 'ratings');
    const q = query(ratingsCol, orderBy('updatedAt', 'desc'));
  
    try {
      const ratingSnapshot = await getDocs(q);
      if (ratingSnapshot.empty) {
        return [];
      }
  
      const ratings = ratingSnapshot.docs.map(doc => doc.data() as Rating);
      const userIds = [...new Set(ratings.map(r => r.userId))];
  
      // Fetch user profiles
      const users: Record<string, { name: string; avatar: string }> = {};
      
      // Firestore 'in' queries are limited to 30 elements.
      // We need to batch the requests if there are more than 30 unique users.
      const userChunks: string[][] = [];
      for (let i = 0; i < userIds.length; i += 30) {
          userChunks.push(userIds.slice(i, i + 30));
      }

      for (const chunk of userChunks) {
          if (chunk.length === 0) continue;
          const usersQuery = query(collection(db, 'users'), where('__name__', 'in', chunk));
          const userSnapshot = await getDocs(usersQuery);
          userSnapshot.forEach(doc => {
            const userData = doc.data();
            users[doc.id] = {
              name: userData.name || 'Anonymous',
              avatar: `https://picsum.photos/seed/${doc.id}/40/40`, // Placeholder avatar
            };
          });
      }
      
      return ratings.map(rating => ({
        ...rating,
        userName: users[rating.userId]?.name || 'Anonymous User',
        userAvatar: users[rating.userId]?.avatar || 'https://picsum.photos/seed/placeholder/40/40',
      }));
  
    } catch (err: any) {
      if (err.code === 'permission-denied') {
        const permissionError = new FirestorePermissionError({
          path: ratingsCol.path,
          operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
      console.error(`Could not get all ratings for course ${courseId}:`, err);
      return [];
    }
  }

interface AddCommentParams {
    courseId: string;
    userId: string;
    userName: string;
    content: string;
    parentId?: string | null;
    lessonSlug: string | null;
}

export async function addCourseComment({
    courseId,
    userId,
    userName,
    content,
    parentId = null,
    lessonSlug,
  }: AddCommentParams) {
    ensureFirebaseInitialized();
    const commentsCol = collection(db, 'courses', courseId, 'comments');
  
    const newCommentData = {
      userId,
      userName,
      content,
      parentId,
      lessonSlug: lessonSlug ?? null,
      lessonId: lessonSlug ?? null,
      courseId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      replyToUserId: null,
      replyToUserName: null,
    };
    
    // Step 1: Create the comment
    let commentRef;
    try {
        commentRef = await addDoc(commentsCol, newCommentData);
        await updateDoc(commentRef, { id: commentRef.id }); // Add the ID to the document
    } catch (err: any) {
        // If creating the comment itself fails, this is a critical error.
        // We can throw the original error or a permission error if applicable.
        console.error("addDoc(comments) failed:", err);
        if (err?.code === "permission-denied") {
            const permissionError = new FirestorePermissionError({
                path: commentsCol.path,
                operation: 'create',
                requestResourceData: newCommentData,
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        throw err; // Re-throw the original error to notify the caller
    }

    // Step 2: Handle notifications (non-blocking)
    try {
        const course = await getCourseById(courseId);
        if (!course) return; // Can't send notifications without course context

        const courseTitle = typeof course.title === 'object' ? (course.title as any).vi : course.title;
        const link = lessonSlug
            ? `/courses/${courseId}/lessons/${lessonSlug}#comment-${commentRef.id}`
            : `/courses/${courseId}#comment-${commentRef.id}`;
        
        let parentComment: Comment | null = null;
        if (parentId) {
            const parentCommentRef = doc(db, 'courses', courseId, 'comments', parentId);
            const parentSnap = await getDoc(parentCommentRef);
            if (parentSnap.exists()) {
                parentComment = parentSnap.data() as Comment;
            }
        }
        
        // Notify course owner if they aren't the one commenting
        if (course.createdBy !== userId) {
            await createNotification({
                userId: course.createdBy,
                senderId: userId,
                titleKey: "notif_new_comment_title",
                messageKey: "notif_new_comment_message",
                messageParams: { userName, courseTitle },
                link,
            });
        }
      
        // Notify the person being replied to
        if (parentComment && parentComment.userId !== userId) {
            await createNotification({
                userId: parentComment.userId,
                senderId: userId,
                titleKey: "notif_reply_comment_title",
                messageKey: "notif_reply_comment_message",
                messageParams: { userName, courseTitle },
                link,
            });
        }
    } catch (notifError) {
        // IMPORTANT: If notification fails, just log it. The comment was successful.
        // Don't throw an error here as it would wrongly indicate the whole operation failed.
        console.warn("createNotification() failed but comment was created:", notifError);
    }
}

function matchLesson(comment: Comment, targetSlug?: string | null) {
  if (!targetSlug) return false;
  
  const lessonTitle = typeof comment.lessonSlug === 'object' && comment.lessonSlug !== null
    ? ((comment.lessonSlug as any).vi || '') 
    : (comment.lessonSlug || '');

  const legacyLessonTitle = typeof comment.lessonId === 'object' && comment.lessonId !== null
    ? ((comment.lessonId as any).vi || '')
    : (comment.lessonId || '');

  // ưu tiên lessonSlug mới
  if (lessonTitle) return slugify(lessonTitle) === targetSlug;
  // fallback legacy: lessonId có thể là slug cũ → so sánh trực tiếp hoặc slugify
  if (legacyLessonTitle) {
    return legacyLessonTitle === targetSlug || slugify(legacyLessonTitle) === targetSlug;
  }
  return false;
}
  
export async function getCourseComments(courseId: string, lessonSlug?: string): Promise<CommentWithUserAndReplies[]> {
    ensureFirebaseInitialized();
    const commentsCol = collection(db, 'courses', courseId, 'comments');
    const q = query(commentsCol, orderBy('createdAt', 'asc'));

    const snapshot = await getDocs(q);
    const allComments: Comment[] = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data(),
    } as Comment));

    const commentsById = new Map<string, Comment>(allComments.map(c => [c.id, c]));
    
    const threads: CommentWithUserAndReplies[] = [];
    const threadMap = new Map<string, CommentWithUserAndReplies>();

    for (const comment of allComments) {
        if (comment.parentId) {
            const rootParentId = findRootParentId(comment.parentId, commentsById);
            if (threadMap.has(rootParentId)) {
                threadMap.get(rootParentId)!.replies.push({ ...comment, replies: [] });
            }
        } else {
            const thread = { ...comment, replies: [] };
            threads.push(thread);
            threadMap.set(comment.id, thread);
        }
    }
    
    // Helper to find the ultimate ancestor of a comment
    function findRootParentId(parentId: string, allCommentsMap: Map<string, Comment>): string {
        let current = allCommentsMap.get(parentId);
        while (current && current.parentId) {
            current = allCommentsMap.get(current.parentId);
        }
        return current ? current.id : parentId;
    }

    const filteredThreads = threads.filter(thread => {
        if (lessonSlug) {
            return matchLesson(thread, lessonSlug);
        } else {
            const hasLesson = !!(thread.lessonSlug && thread.lessonSlug.length) || !!(thread.lessonId && String(thread.lessonId).length);
            return !hasLesson;
        }
    });

    // Sort replies within each thread chronologically
    filteredThreads.forEach(thread => {
        thread.replies.sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis());
    });

    // Sort threads by most recent activity (either parent or last reply)
    filteredThreads.sort((a, b) => {
        const lastActivityA = a.replies.length > 0 ? a.replies[a.replies.length - 1].createdAt : a.createdAt;
        const lastActivityB = b.replies.length > 0 ? b.replies[b.replies.length - 1].createdAt : b.createdAt;
        return lastActivityB.toMillis() - lastActivityA.toMillis();
    });

    return filteredThreads;
}

export async function updateCourseComment(courseId: string, commentId: string, content: string): Promise<void> {
    ensureFirebaseInitialized();
    const commentRef = doc(db, 'courses', courseId, 'comments', commentId);
    const updateData = {
        content,
        updatedAt: serverTimestamp(),
    };
    try {
        await updateDoc(commentRef, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
            path: commentRef.path,
            operation: 'update',
            requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to update comment.');
    }
}


export async function deleteCourseComment(courseId: string, commentId: string): Promise<void> {
    ensureFirebaseInitialized();
    const commentRef = doc(db, 'courses', courseId, 'comments', commentId);
    return deleteDoc(commentRef).catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
            path: commentRef.path,
            operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError || new Error('Failed to delete comment.');
    });
}

    