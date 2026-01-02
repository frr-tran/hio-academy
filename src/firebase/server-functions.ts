
'use server';

import * as admin from 'firebase-admin';
import { Course, CourseWithProgress, LessonProgress } from './courses'; // Reuse client-side types
import { LearningPath } from './learning-paths';
import { slugify } from '@/lib/utils';
import { Timestamp, DocumentData } from 'firebase-admin/firestore';
import { Role } from './auth';

// Helper function to initialize Firebase Admin SDK if not already done
function initializeAdminApp() {
    console.log('[SERVER FUNCTIONS] initializeAdminApp called.');
    if (admin.apps.length > 0) {
        console.log('[SERVER FUNCTIONS] Firebase Admin App already exists.');
        return admin.app();
    }

    console.log('[SERVER FUNCTIONS] Initializing new Firebase Admin App.');
    const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (serviceAccountKey) {
        try {
            const serviceAccount = JSON.parse(serviceAccountKey);
            return admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
            });
        } catch (e) {
            console.error("[SERVER FUNCTIONS] Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY:", e);
            throw new Error("Could not initialize Firebase Admin SDK. Service account key is invalid.");
        }
    } else {
        console.warn("[SERVER FUNCTIONS] Firebase Admin SDK not initialized. FIREBASE_SERVICE_ACCOUNT_KEY is missing.");
        throw new Error("Could not initialize Firebase Admin SDK. Service account key is not set.");
    }
}

// Initialize Admin App once per server instance
let adminApp: admin.app.App | undefined;
try {
    adminApp = initializeAdminApp();
} catch (e) {
    console.error("[SERVER FUNCTIONS] Critical initialization failure:", e);
}

const db = adminApp ? adminApp.firestore() : null;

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

// Corrected server-side version of getCourseById
export async function getCourseById(id: string): Promise<Course | null> {
    console.log(`[SERVER FUNCTIONS] getCourseById called for ID: ${id}`);
    if (!db) {
        console.error("[SERVER FUNCTIONS] Firestore Admin is not initialized. Cannot fetch course.");
        return null;
    }
    try {
        console.log(`[SERVER FUNCTIONS] Attempting to fetch doc from 'courses/${id}'`);
        const docRef = db.collection('courses').doc(id);
        const docSnap = await docRef.get();

        if (docSnap.exists) {
            console.log(`[SERVER FUNCTIONS] Found course document for ID: ${id}`);
            const data = docSnap.data() as DocumentData;
            // Ensure all fields, especially `modules`, are correctly mapped.
            return {
                id: docSnap.id,
                title: data.title,
                description: data.description,
                level: data.level || 'beginner',
                videoUrl: data.videoUrl || null,
                thumbnailUrl: data.thumbnailUrl || null,
                createdAt: data.createdAt as Timestamp,
                updatedAt: data.updatedAt as Timestamp,
                modules: data.modules || [], // IMPORTANT: Ensure modules array is included
                status: data.status || 'draft',
                isPublic: data.isPublic === undefined ? true : data.isPublic,
                createdBy: data.createdBy,
                averageRating: data.averageRating || 0,
                ratingCount: data.ratingCount || 0,
                enrollmentCount: data.enrollmentCount || 0,
                quiz: data.quiz || [],
                courseFlowId: data.courseFlowId || '',
            } as Course;
        } else {
            console.log(`[SERVER FUNCTIONS] Course with ID ${id} not found in the root 'courses' collection.`);
            return null;
        }
    } catch (error) {
        console.error(`[SERVER FUNCTIONS] Error fetching course with ID ${id} from server:`, error);
        return null;
    }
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
