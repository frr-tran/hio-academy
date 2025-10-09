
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
    collectionGroup,
    getCountFromServer,
    limit,
  } from 'firebase/firestore';
  import { getFunctions, httpsCallable } from "firebase/functions";
  import { ref, uploadBytesResumable, getDownloadURL, uploadString, uploadBytes } from "firebase/storage";
  import { app, storage, db } from './config';
  import { slugify } from '../utils';
  import { errorEmitter } from './error-emitter';
  import { FirestorePermissionError } from './errors';
import { UserProfile } from './auth';

  export interface Module {
    title: string;
    type: 'text' | 'videoUrl' | 'videoUpload' | 'file';
    content: string; // For 'text' and 'videoUrl'
    fileUrl: string | null; // For 'videoUpload' and 'file'
    fileName: string | null; // To display the name of the uploaded file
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
    userId: string;
    courseId: string;
    lessonId: string;
    completed: boolean;
    updatedAt: Date;
    progress?: number;
    videoTimestamp?: number;
    quizScore?: number;
  }

  export type ProgressStatus = 'view' | 'complete' | 'incomplete';

  export interface CertificateData {
    id: string;
    userId: string;
    courseId: string;
    courseTitle: string;
    userName: string;
    completionDate: Timestamp;
    congratulatoryMessage: string;
    createdAt: Timestamp;
    certificateImageUrl: string | null;
    storagePath?: string;
  }


  export async function createCourse(courseData: Omit<Course, 'id' | 'createdAt' | 'updatedAt'>) {
    const coursesCol = collection(db, 'courses');
    const newCourseData = {
      ...courseData,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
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
        throw serverError;
      });
  }

  export async function getAllCourses(userId?: string, role?: string | null): Promise<Course[]> {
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
    const coursesCol = collection(db, 'courses');
    const q = query(coursesCol, where('createdBy', '==', teacherId), orderBy('updatedAt', 'desc'));
    try {
      const courseSnapshot = await getDocs(q);
      return courseSnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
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
    const courseDocRef = doc(db, 'courses', id);
    try {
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

  export async function updateCourse(id: string, courseData: Partial<Omit<Course, 'id' | 'createdAt'>>) {
    const courseDoc = doc(db, 'courses', id);
    const updateData: any = {
        ...courseData,
        updatedAt: Timestamp.now(),
    };
    
    // Make sure createdBy is not part of the update payload unless it's a new course
    if(courseData.createdBy) {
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
        throw serverError;
    }
  }

  export function deleteCourse(id: string) {
    const courseDoc = doc(db, 'courses', id);
    deleteDoc(courseDoc)
      .catch(async (serverError) => {
          const permissionError = new FirestorePermissionError({
              path: courseDoc.path,
              operation: 'delete',
          });
          errorEmitter.emit('permission-error', permissionError);
      });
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
        
        throw serverError;
      });
  }
  
  export async function withdrawFromCourse(userId: string, courseId: string): Promise<void> {
    const functions = getFunctions(app);
    const doWithdraw = httpsCallable(functions, 'withdrawFromCourse');
    await doWithdraw({ courseId });
  }
  
  export async function checkEnrollment(userId: string, courseId: string): Promise<boolean> {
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

  export async function getEnrolledUsersForCourse(courseId: string): Promise<(UserProfile & { enrolledAt: Date })[]> {
    const enrollmentsCol = collection(db, 'courses', courseId, 'enrollments');
    const snapshot = await getDocs(enrollmentsCol);
    const userIds = snapshot.docs.map(doc => doc.id);
  
    if (userIds.length === 0) {
      return [];
    }
  
    const usersCol = collection(db, 'users');
    const usersQuery = query(usersCol, where('__name__', 'in', userIds));
    const usersSnapshot = await getDocs(usersQuery);
  
    const usersData: Record<string, UserProfile> = {};
    usersSnapshot.docs.forEach(doc => {
      usersData[doc.id] = { uid: doc.id, ...doc.data() } as UserProfile
    });

    const enrollmentDates = new Map(snapshot.docs.map(doc => [doc.id, (doc.data().enrolledAt as Timestamp).toDate()]));
    
    return userIds.map(uid => {
      const user = usersData[uid];
      const enrolledAt = enrollmentDates.get(uid);
      return {
        ...user,
        createdAt: (user.createdAt as unknown as Timestamp).toDate(),
        enrolledAt: enrolledAt || new Date(), // Fallback to now, though it should exist
      };
    }).filter(user => user.uid); // Filter out any potential mismatches
  }

export async function getLessonProgressForCourse(userId: string, courseId: string): Promise<Map<string, LessonProgress>> {
    const progressMap = new Map<string, LessonProgress>();
    const progressCol = collection(db, 'progress');
    const q = query(progressCol, where('userId', '==', userId), where('courseId', '==', courseId));

    try {
        const querySnapshot = await getDocs(q);
        querySnapshot.forEach((d) => {
            const data = d.data() as Omit<LessonProgress, 'updatedAt'> & { updatedAt: Timestamp };
            // The document ID is now `${userId}_${courseId}_${lessonId}`
            // The key for the map on the client side should probably be just the lessonId for simplicity.
            const clientKey = `${courseId}_${slugify(data.lessonId)}`;

            progressMap.set(clientKey, {
                userId: data.userId,
                courseId: data.courseId,
                lessonId: data.lessonId,
                completed: !!data.completed,
                updatedAt: data.updatedAt.toDate(),
                progress: data.progress,
                videoTimestamp: data.videoTimestamp,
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

export function markLessonProgress(
    userId: string,
    courseId: string,
    lessonId: string,
    status: ProgressStatus,
    value?: number
) {
    // Use a user-owned document ID to satisfy security rules and avoid collisions.
    const progressDocId = `${userId}_${courseId}_${lessonId}`;
    const progressDocRef = doc(db, 'progress', progressDocId);

    const partialData: any = {};
    if (status === 'complete' || status === 'incomplete') {
        partialData.completed = status === 'complete';
    }
    if (typeof value === 'number') {
        partialData.videoTimestamp = value;
    }

    // Always send userId, courseId and lessonId so:
    // - create passes (userId must == uid per rules)
    // - future updates don't attempt to change courseId/lessonId (rules forbid changing once set)
    const data = {
        ...partialData,
        userId,
        courseId,
        lessonId,
        updatedAt: Timestamp.now(),
    };

    return setDoc(progressDocRef, data, { merge: true }).catch(async (serverError) => {
        const permissionError = new FirestorePermissionError({
            path: progressDocRef.path,
            operation: 'update',
            requestResourceData: data,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    });
}


export async function getCertificate(userId: string, courseId: string): Promise<CertificateData | null> {
    const certId = `${userId}_${courseId}`;
    const certRef = doc(db, 'certificates', certId);

    try {
        const docSnap = await getDoc(certRef);
        if (docSnap.exists()) {
            const data = docSnap.data();
            return {
                id: docSnap.id,
                ...data
            } as CertificateData;
        }
        return null;
    } catch (err: any) {
        if (err.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: certRef.path,
                operation: 'get',
            });
            errorEmitter.emit('permission-error', permissionError);
            throw err;
        }
        throw err;
    }
}


export async function saveCertificate(userId: string, courseId: string, certificateData: Partial<Omit<CertificateData, 'id' | 'createdAt'>>): Promise<string> {
  const certId = `${userId}_${courseId}`;
  const certRef = doc(db, 'certificates', certId);
  
  const dataToSave: any = {
    ...certificateData,
    userId: userId,
    courseId: courseId,
  };

  // Only set createdAt on initial creation, otherwise set updatedAt
  const docSnap = await getDoc(certRef);
  if (!docSnap.exists()) {
    dataToSave.createdAt = Timestamp.now();
  } else {
    dataToSave.updatedAt = Timestamp.now();
  }


  return setDoc(certRef, dataToSave, { merge: true })
    .then(() => certId)
    .catch(async (serverError) => {
      const permissionError = new FirestorePermissionError({
        path: certRef.path,
        operation: 'create', // or 'update'
        requestResourceData: dataToSave,
      });
      errorEmitter.emit('permission-error', permissionError);
      throw serverError;
    });
}


export async function uploadCertificateImage(userId: string, courseId: string, dataUrl: string): Promise<{ downloadURL: string; storagePath: string }> {
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    
    // 1. Upload private copy for backup/auditing (user-owned path)
    const privateStoragePath = `certificates/${userId}/${courseId}.png`;
    const privateStorageRef = ref(storage, privateStoragePath);
    await uploadBytes(privateStorageRef, blob, {
        contentType: 'image/png',
        customMetadata: { userId, courseId },
    }).catch(err => {
      console.error("Failed to upload private certificate copy:", err);
      throw err;
    });

    // 2. Upload public copy for sharing
    const publicFileId = `${userId}_${courseId}`;
    const publicStoragePath = `public-certificates/${publicFileId}.png`;
    const publicStorageRef = ref(storage, publicStoragePath);
    
    await uploadBytes(publicStorageRef, blob, {
        contentType: 'image/png',
        cacheControl: 'public,max-age=31536000,immutable',
        customMetadata: { userId, courseId },
    }).catch(err => {
      console.error("Failed to upload public certificate copy:", err);
      throw err;
    });

    // 3. Get the download URL from the public copy
    const downloadURL = await getDownloadURL(publicStorageRef);

    return { downloadURL, storagePath: publicStoragePath };
}



export interface CourseWithProgress extends Course {
    progress: number;
    lastViewedLessonSlug?: string;
    lastViewedAt?: Date;
}
  
export async function getEnrolledCoursesWithProgress(userId: string): Promise<CourseWithProgress[]> {
    // 1. Get all course IDs the user is enrolled in
    const enrolledCourseIds = await getUserEnrolledCourses(userId);
    if (enrolledCourseIds.length === 0) {
      return [];
    }
  
    // 2. Get all progress documents for that user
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
  
    // 3. Get all the course documents for the enrolled courses
    const coursesCol = collection(db, 'courses');
    const coursesQuery = query(coursesCol, where('__name__', 'in', enrolledCourseIds));
    const coursesSnapshot = await getDocs(coursesQuery);
  
    const enrolledCourses = coursesSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    } as Course));
  
    // 4. Calculate progress and find last viewed lesson for each course
    const coursesWithProgress = enrolledCourses.map(course => {
        const courseProgressDocs = allUserProgressDocs.filter(p => p.courseId === course.id);
        const completedModules = courseProgressDocs.filter(p => p.completed).length;
        const totalModules = course.modules.length > 0 ? course.modules.length : 1; // Avoid division by zero
        const progressPercentage = (completedModules / totalModules) * 100;

        let lastViewedLessonSlug: string | undefined = undefined;
        let lastViewedAt: Date | undefined = undefined;

        if (courseProgressDocs.length > 0) {
            const mostRecentProgress = courseProgressDocs.reduce((latest, current) => {
                return latest.updatedAt > current.updatedAt ? latest : current;
            });
            lastViewedLessonSlug = slugify(mostRecentProgress.lessonId);
            lastViewedAt = mostRecentProgress.updatedAt;
        }

        return {
            ...course,
            progress: progressPercentage,
            lastViewedLessonSlug,
            lastViewedAt,
        };
    });
  
    return coursesWithProgress;
  }
  
export async function getStudentProgressForCourse(courseId: string): Promise<{ userId: string, progress: number }[]> {
    // 1. Get all enrollments for the course to find user IDs
    const enrollmentsCol = collection(db, 'courses', courseId, 'enrollments');
    const enrollmentsSnapshot = await getDocs(enrollmentsCol);
    const studentIds = enrollmentsSnapshot.docs.map(doc => doc.id);

    if (studentIds.length === 0) {
        return [];
    }

    // 2. Get the course document to know the total number of modules
    const course = await getCourseById(courseId);
    const totalModules = course?.modules?.length || 1; // Avoid division by zero

    // 3. Get all progress documents for the users in this course
    const progressCol = collection(db, 'progress');
    const progressQuery = query(progressCol, where('courseId', '==', courseId), where('userId', 'in', studentIds));
    const progressSnapshot = await getDocs(progressQuery);
    
    // 4. Group progress by user
    const progressByUser = new Map<string, number>();
    progressSnapshot.forEach(doc => {
        const data = doc.data();
        if (data.completed) {
            const currentCount = progressByUser.get(data.userId) || 0;
            progressByUser.set(data.userId, currentCount + 1);
        }
    });

    // 5. Calculate percentage for each student
    const studentProgress = studentIds.map(userId => {
        const completedCount = progressByUser.get(userId) || 0;
        const percentage = (completedCount / totalModules) * 100;
        return {
            userId,
            progress: percentage,
        };
    });

    return studentProgress;
}


export async function getTotalEnrollments(): Promise<number> {
    try {
        const enrollmentsColGroup = collectionGroup(db, 'enrollments');
        const snapshot = await getCountFromServer(enrollmentsColGroup);
        return snapshot.data().count;
    } catch (err: any) {
        if (err.code === 'permission-denied') {
            const permissionError = new FirestorePermissionError({
                path: 'enrollments', // This is a collection group, path is not specific
                operation: 'list',
            });
            errorEmitter.emit('permission-error', permissionError);
        }
        // Re-throw other errors
        throw err;
    }
}

export async function getCourseEnrollmentCounts(courseIds: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (courseIds.length === 0) {
      return counts;
    }
  
    // Firestore 'in' queries are limited to 30 items. We might need to batch this.
    const MAX_IN_QUERIES = 30;
    const promises = [];
  
    for (let i = 0; i < courseIds.length; i += MAX_IN_QUERIES) {
      const batchIds = courseIds.slice(i, i + MAX_IN_QUERIES);
      const enrollmentsColGroup = collectionGroup(db, 'enrollments');
      const q = query(enrollmentsColGroup, where('courseId', 'in', batchIds));
      promises.push(getDocs(q));
    }
  
    try {
      const snapshots = await Promise.all(promises);
      snapshots.forEach(snapshot => {
        snapshot.forEach(doc => {
          const data = doc.data();
          const courseId = data.courseId;
          counts.set(courseId, (counts.get(courseId) || 0) + 1);
        });
      });
    } catch (err: any) {
      if (err.code === 'permission-denied') {
        const permissionError = new FirestorePermissionError({
          path: 'enrollments',
          operation: 'list',
        });
        errorEmitter.emit('permission-error', permissionError);
      }
      throw err;
    }
  
    return counts;
  }

  export async function transferCourseOwnership(courseId: string, newOwnerId: string) {
    const courseDoc = doc(db, 'courses', courseId);
    const updateData = { createdBy: newOwnerId };

    try {
        await updateDoc(courseDoc, updateData);
    } catch (serverError: any) {
        const permissionError = new FirestorePermissionError({
          path: courseDoc.path,
          operation: 'update',
          requestResourceData: updateData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
  }

    
