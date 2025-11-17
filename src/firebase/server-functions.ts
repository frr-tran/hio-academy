
import * as admin from 'firebase-admin';
import { Course, CourseWithProgress, LessonProgress } from './courses'; // Reuse client-side types
import { LearningPath } from './learning-paths';
import { slugify } from '@/lib/utils';
import { Timestamp, DocumentData } from 'firebase-admin/firestore';
import { Role } from './auth';

// Initialize Firebase Admin SDK only if the service account key is available
if (!admin.apps.length) {
    const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

    if (serviceAccountKey) {
        try {
            const serviceAccount = JSON.parse(serviceAccountKey);
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
            });
        } catch (e) {
            console.error("Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY:", e);
        }
    } else {
        console.warn("Firebase Admin SDK not initialized. FIREBASE_SERVICE_ACCOUNT_KEY is missing.");
    }
}

const db = admin.apps.length ? admin.firestore() : null;

// Server-side function to create a user with Firebase Admin SDK
export async function createUserWithEmail_admin(name: string, email: string, password: string, role: Role) {
    if (!db) {
        throw new Error("Firestore Admin is not initialized. Cannot create user.");
    }
    
    const userRecord = await admin.auth().createUser({
        email,
        password,
        displayName: name,
    });

    const userProfileData = {
        name,
        email: userRecord.email!,
        role,
        createdAt: Timestamp.now(),
        onboardingCompleted: false,
    };

    await db.collection('users').doc(userRecord.uid).set(userProfileData);

    return {
        uid: userRecord.uid,
        email: userRecord.email,
        displayName: userRecord.displayName,
    };
}


// Server-side version of getAllCourses
export async function getAllCourses(): Promise<Course[]> {
    if (!db) {
        console.error("Firestore Admin is not initialized. Cannot fetch courses.");
        return [];
    }
    const coursesCol = db.collection('courses');
    const q = coursesCol.where('isPublic', '==', true).where('status', '==', 'published').orderBy('updatedAt', 'desc');
    const snapshot = await q.get();
    return snapshot.docs.map((doc: DocumentData) => {
        const data = doc.data();
        return {
            id: doc.id,
            ...data,
            createdAt: data.createdAt as Timestamp,
            updatedAt: data.updatedAt as Timestamp,
        } as Course;
    });
}

// Server-side version of getUserEnrolledCourses
export async function getUserEnrolledCourses(userId: string): Promise<string[]> {
    if (!db) {
        console.error("Firestore Admin is not initialized. Cannot fetch user enrollments.");
        return [];
    }
    const enrollmentsCol = db.collection(`users/${userId}/enrollments`);
    const snapshot = await enrollmentsCol.get();
    return snapshot.docs.map((doc: DocumentData) => doc.id);
}

// Server-side version of getLessonProgressForCourse
export async function getLessonProgressForCourse(userId: string, courseId: string): Promise<Map<string, LessonProgress>> {
    if (!db) {
        console.error("Firestore Admin is not initialized. Cannot fetch lesson progress.");
        return new Map();
    }
    const progressMap = new Map<string, LessonProgress>();
    const progressCol = db.collection('progress');
    const q = progressCol.where('userId', '==', userId).where('courseId', '==', courseId);

    const querySnapshot = await q.get();
    querySnapshot.forEach((d: DocumentData) => {
        const data = d.data() as Omit<LessonProgress, 'updatedAt'> & { updatedAt: Timestamp };
        const clientKey = `${courseId}_${slugify(data.lessonId)}`;

        progressMap.set(clientKey, {
            ...data,
            updatedAt: data.updatedAt.toDate(),
        });
    });
    return progressMap;
}


// Server-side version of getEnrolledCoursesWithProgress
export async function getEnrolledCoursesWithProgress(userId: string): Promise<CourseWithProgress[]> {
    if (!db) {
        console.error("Firestore Admin is not initialized. Cannot fetch enrolled courses with progress.");
        return [];
    }
    const enrolledCourseIds = await getUserEnrolledCourses(userId);
    if (enrolledCourseIds.length === 0) {
        return [];
    }

    const progressCol = db.collection('progress');
    const progressQuery = progressCol.where('userId', '==', userId);
    const progressSnapshot = await progressQuery.get();
    const allUserProgressDocs = progressSnapshot.docs.map((d: DocumentData) => {
        const data = d.data();
        return {
            ...data,
            updatedAt: (data.updatedAt as Timestamp).toDate(),
        } as LessonProgress;
    });

    const coursesCol = db.collection('courses');
    // Firestore 'in' query is limited to 30 elements
    const courseChunks: Course[] = [];
    for (let i = 0; i < enrolledCourseIds.length; i += 30) {
        const chunkIds = enrolledCourseIds.slice(i, i + 30);
        if (chunkIds.length > 0) {
            const coursesQuery = coursesCol.where(admin.firestore.FieldPath.documentId(), 'in', chunkIds);
            const coursesSnapshot = await coursesQuery.get();
            coursesSnapshot.docs.forEach((doc: DocumentData) => {
                courseChunks.push({
                    id: doc.id,
                    ...doc.data(),
                } as Course)
            });
        }
    }

    const coursesWithProgress = courseChunks.map(course => {
        const courseProgressDocs = allUserProgressDocs.filter((p: LessonProgress) => p.courseId === course.id);
        const completedModules = courseProgressDocs.filter(p => p.completed).length;
        const totalModules = course.modules.length > 0 ? course.modules.length : 1;
        const progressPercentage = (completedModules / totalModules) * 100;

        let lastViewedLessonSlug: string | undefined = undefined;
        let lastViewedAt: Date | undefined = undefined;

        if (courseProgressDocs.length > 0) {
            const mostRecentProgress = courseProgressDocs.reduce((latest, current) => {
                return latest.updatedAt > current.updatedAt ? latest : current;
            });
            lastViewedLessonSlug = slugify(mostRecentProgress.lessonId);
            lastViewedAt = mostRecentProgress.updatedAt;
        } else if (course.modules.length > 0) {
            lastViewedLessonSlug = slugify(typeof course.modules[0].title === 'string' ? course.modules[0].title : course.modules[0].title.vi);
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


// Server-side version of getAllLearningPaths
export async function getAllLearningPaths(): Promise<LearningPath[]> {
    if (!db) {
        console.error("Firestore Admin is not initialized. Cannot fetch learning paths.");
        return [];
    }
    const learningPathsCol = db.collection('learning-paths');
    const q = learningPathsCol.orderBy('updatedAt', 'desc');
    const snapshot = await q.get();
    return snapshot.docs.map((doc: DocumentData) => ({ id: doc.id, ...doc.data() } as LearningPath));
}
