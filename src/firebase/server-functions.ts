
'use server';

import * as admin from 'firebase-admin';
import { Course } from './courses'; // Reuse client-side types
import { LearningPath } from './learning-paths';
import { Timestamp, DocumentData, Firestore } from 'firebase-admin/firestore';

// Helper function to initialize Firebase Admin SDK if not already done
function getDb(): Firestore {
    if (admin.apps.length === 0) {
        // When running in a Google Cloud environment, the SDK can automatically find credentials.
        admin.initializeApp();
        console.log('[SERVER FUNCTIONS] Firebase Admin SDK initialized automatically.');
    }
    return admin.firestore();
}


// Server-side version of getAllCourses
export async function getAllCourses(): Promise<Course[]> {
    const db = getDb();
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
    const db = getDb();
    console.log(`[SERVER FUNCTIONS] getCourseById called for ID: ${id}`);
    try {
        const docRef = db.collection('courses').doc(id);
        const docSnap = await docRef.get();

        if (docSnap.exists) {
            const data = docSnap.data() as DocumentData;
            console.log(`[SERVER FUNCTIONS] Document found for ID: ${id}. Title: ${data.title?.vi || data.title}`);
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
            console.log(`[SERVER FUNCTIONS] Course with ID ${id} not found.`);
            return null;
        }
    } catch (error) {
        console.error(`[SERVER FUNCTIONS] Error fetching course with ID ${id} from server:`, error);
        return null;
    }
}

// Server-side version of getUserEnrolledCourses
export async function getUserEnrolledCourses(userId: string): Promise<string[]> {
    const db = getDb();
    const enrollmentsCol = db.collection(`users/${userId}/enrollments`);
    const snapshot = await enrollmentsCol.get();
    return snapshot.docs.map((doc: DocumentData) => doc.id);
}

// Server-side version of getLessonProgressForCourse
export async function getLessonProgressForCourse(userId: string, courseId: string): Promise<Map<string, any>> {
    const db = getDb();
    const progressMap = new Map<string, any>();
    const progressCol = db.collection('progress');
    const q = progressCol.where('userId', '==', userId).where('courseId', '==', courseId);

    const querySnapshot = await q.get();
    querySnapshot.forEach((d: DocumentData) => {
        const data = d.data();
        // Assuming lessonId is a string and used as part of the key
        const clientKey = `${courseId}_${data.lessonId}`;
        progressMap.set(clientKey, {
            ...data,
            updatedAt: (data.updatedAt as Timestamp).toDate(),
        });
    });
    return progressMap;
}


// Server-side version of getEnrolledCoursesWithProgress
export async function getEnrolledCoursesWithProgress(userId: string): Promise<any[]> {
    const db = getDb();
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
        };
    });

    const coursesCol = db.collection('courses');
    // Firestore 'in' query is limited to 30 elements
    const courseChunks: any[] = [];
    for (let i = 0; i < enrolledCourseIds.length; i += 30) {
        const chunkIds = enrolledCourseIds.slice(i, i + 30);
        if (chunkIds.length > 0) {
            const coursesQuery = coursesCol.where(admin.firestore.FieldPath.documentId(), 'in', chunkIds);
            const coursesSnapshot = await coursesQuery.get();
            coursesSnapshot.docs.forEach((doc: DocumentData) => {
                courseChunks.push({
                    id: doc.id,
                    ...doc.data(),
                })
            });
        }
    }

    const coursesWithProgress = courseChunks.map(course => {
        const courseProgressDocs = allUserProgressDocs.filter(p => p.courseId === course.id);
        const completedModules = courseProgressDocs.filter(p => p.completed).length;
        const totalModules = course.modules?.length > 0 ? course.modules.length : 1;
        const progressPercentage = (completedModules / totalModules) * 100;

        let lastViewedLessonSlug: string | undefined = undefined;
        let lastViewedAt: Date | undefined = undefined;

        if (courseProgressDocs.length > 0) {
            const mostRecentProgress = courseProgressDocs.reduce((latest, current) => {
                return latest.updatedAt > current.updatedAt ? latest : current;
            });
            lastViewedLessonSlug = mostRecentProgress.lessonId;
            lastViewedAt = mostRecentProgress.updatedAt;
        } else if (course.modules?.length > 0) {
            lastViewedLessonSlug = typeof course.modules[0].title === 'string' ? course.modules[0].title : course.modules[0].title.vi;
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
    const db = getDb();
    const learningPathsCol = db.collection('learning-paths');
    const q = learningPathsCol.orderBy('updatedAt', 'desc');
    const snapshot = await q.get();
    return snapshot.docs.map((doc: DocumentData) => ({ id: doc.id, ...doc.data() } as LearningPath));
}
