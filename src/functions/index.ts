
import {initializeApp, getApps} from 'firebase-admin/app';
import {getFirestore, FieldValue, Timestamp} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {https, HttpsError} from 'firebase-functions/v2';
import {z} from 'zod';

// Initialize Firebase Admin SDK
if (getApps().length === 0) {
  initializeApp();
}
const db = getFirestore();
const storage = getStorage();

// ======= HELPERS =======

/**
 * Asserts that the caller is either a teacher or an admin.
 * @param uid The user's UID from context.auth.
 * @returns The user's role ("teacher" or "admin").
 * @throws HttpsError 'permission-denied' if the user is not found or not authorized.
 */
async function assertTeacherOrAdmin(
  uid: string | undefined
): Promise<'teacher' | 'admin'> {
  if (!uid) {
    throw new HttpsError('unauthenticated', 'User must be authenticated.');
  }
  const userDoc = await db.collection('users').doc(uid).get();
  const userData = userDoc.data();
  const role = userData?.role;

  if (role === 'admin' || role === 'teacher') {
    return role;
  }

  throw new HttpsError(
    'permission-denied',
    'User does not have sufficient permissions.'
  );
}

/**
 * Creates a URL-friendly slug from a string.
 * @param title The string to slugify.
 * @returns A kebab-case string.
 */
function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

/**
 * Ensures a given slug is unique in the 'courses' collection.
 * Appends '-2', '-3', etc., if the base slug already exists.
 * @param tx A Firestore transaction.
 * @param slugBase The base slug to check for uniqueness.
 * @returns A unique slug string.
 */
async function ensureUniqueSlug(
  tx: FirebaseFirestore.Transaction,
  slugBase: string
): Promise<string> {
  let slug = slugBase;
  let counter = 2;
  let isUnique = false;

  while (!isUnique) {
    const slugQuery = db.collection('courses').where('slug', '==', slug);
    const snapshot = await tx.get(slugQuery);
    if (snapshot.empty) {
      isUnique = true;
    } else {
      slug = `${slugBase}-${counter}`;
      counter++;
    }
  }
  return slug;
}

/**
 * Verifies a file path belongs to the user's temp directory, moves it, and returns its new URL.
 * @param uid The user's UID.
 * @param tmpPath The temporary storage path provided by the client.
 * @param destPath The canonical destination path.
 * @returns A promise resolving to the public URL and new storage path.
 * @throws HttpsError 'invalid-argument', 'not-found', or 'internal'.
 */
async function moveFromTmpOrThrow(
  uid: string,
  tmpPath: string,
  destPath: string
): Promise<{publicUrl: string; storagePath: string}> {
  if (!tmpPath.startsWith(`tmp/${uid}/`)) {
    throw new HttpsError('invalid-argument', `Invalid temporary file path: ${tmpPath}.`);
  }

  const bucket = storage.bucket();
  const file = bucket.file(tmpPath);
  const [exists] = await file.exists();
  if (!exists) {
    throw new HttpsError('not-found', `Temporary file not found at path: ${tmpPath}.`);
  }

  const [metadata] = await file.getMetadata();
  if (!metadata.contentType?.startsWith('video/')) {
    throw new HttpsError('invalid-argument', 'File must be a video.');
  }

  await file.move(destPath);
  const newFile = bucket.file(destPath);
  
  // Create a signed URL that is effectively public but tied to a token.
  // This is a common pattern for public-but-not-guessable URLs.
  const [publicUrl] = await newFile.getSignedUrl({
    action: 'read',
    expires: '01-01-2500', // Far-future expiration date
  });

  return {publicUrl, storagePath: destPath};
}

// ======= ZOD SCHEMAS =======

const CreateCourseInfoSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().max(2000).optional(),
  level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  courseVideoPath: z.string().nullable().optional(),
});

const CreateModuleSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  type: z.enum(['text', 'video']),
  order: z.number().int().min(1),
  content: z.object({
    text: z.string().optional(),
    videoPath: z.string().nullable().optional(),
  }).optional(),
});

const CreateCourseSettingsSchema = z.object({
  status: z.enum(['draft', 'published']),
  makePublic: z.boolean(),
});

const CreateCoursePayloadSchema = z.object({
  info: CreateCourseInfoSchema,
  modules: z.array(CreateModuleSchema),
  settings: CreateCourseSettingsSchema,
});

const UpdateSettingsPayloadSchema = z.object({
  courseId: z.string(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  makePublic: z.boolean().optional(),
});

const UpsertModuleSchema = z.object({
    lessonId: z.string().optional(),
    title: z.string(),
    type: z.enum(['text', 'video']),
    order: z.number().int().min(1),
    content: z.object({
        text: z.string().optional(),
        videoPath: z.string().nullable().optional(),
    }).optional(),
});

const UpsertModulesPayloadSchema = z.object({
    courseId: z.string(),
    upserts: z.array(UpsertModuleSchema).optional(),
    deletes: z.array(z.string()).optional(),
})

const WithdrawFromCoursePayloadSchema = z.object({
  courseId: z.string(),
});


// ======= CALLABLE FUNCTIONS =======

/**
 * Callable: createCourseWithModules
 * Creates a course and its associated lessons atomically.
 */
export const createCourseWithModules = https.onCall(
  {maxInstances: 5},
  async (request) => {
    const {auth, data} = request;
    const uid = auth?.uid;
    const role = await assertTeacherOrAdmin(uid);

    const payload = CreateCoursePayloadSchema.safeParse(data);
    if (!payload.success) {
      throw new HttpsError('invalid-argument', 'Invalid payload.', payload.error.flatten());
    }
    const {info, modules, settings} = payload.data;
    
    // Validate module order uniqueness
    const orders = modules.map(m => m.order);
    if (new Set(orders).size !== orders.length) {
        throw new HttpsError('invalid-argument', 'Module `order` values must be unique.');
    }

    // Teacher-specific validation
    if (role === 'teacher' && settings.status === 'published' && modules.length === 0) {
      throw new HttpsError('failed-precondition', 'Teachers must add at least one module to publish a course.');
    }

    const courseId = db.collection('courses').doc().id;
    
    try {
      const {slug, publicCourseVideoUrl, courseVideoStoragePath} = await db.runTransaction(async (tx) => {
        const slugBase = slugify(info.title);
        const uniqueSlug = await ensureUniqueSlug(tx, slugBase);

        // --- Handle Course Video ---
        let publicCourseVideoUrl: string | null = null;
        let courseVideoStoragePath: string | null = null;
        if (info.courseVideoPath) {
          const filename = info.courseVideoPath.split('/').pop();
          const destPath = `courses/${courseId}/intro/${filename}`;
          const { publicUrl, storagePath } = await moveFromTmpOrThrow(uid!, info.courseVideoPath, destPath);
          publicCourseVideoUrl = publicUrl;
          courseVideoStoragePath = storagePath;
        }

        const courseRef = db.collection('courses').doc(courseId);
        const newCourseData = {
          ...info,
          courseVideoPath: undefined, // remove temp path
          slug: uniqueSlug,
          visibility: settings.makePublic ? 'public' : 'private',
          status: settings.status,
          teacherId: role === 'teacher' ? uid : null,
          teacherIds: role === 'teacher' ? [uid] : [],
          coverUrl: null,
          courseVideoUrl: publicCourseVideoUrl,
          courseVideoStoragePath: courseVideoStoragePath,
          metrics: {enrollCount: 0, ratingAvg: 0, ratingCount: 0},
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        };
        tx.set(courseRef, newCourseData);
        
        return { slug: uniqueSlug, publicCourseVideoUrl, courseVideoStoragePath };
      });

      // --- Handle Modules (outside transaction due to storage operations) ---
      const batch = db.batch();
      const lessonIds: {order: number; lessonId: string}[] = [];

      for (const module of modules) {
        const lessonId = module.id || db.collection('courses').doc(courseId).collection('lessons').doc().id;
        const lessonRef = db.collection('courses').doc(courseId).collection('lessons').doc(lessonId);
        lessonIds.push({ order: module.order, lessonId });

        let videoUrl: string | null = null;
        let videoStoragePath: string | null = null;

        if (module.type === 'video' && module.content?.videoPath) {
          const filename = module.content.videoPath.split('/').pop();
          const destPath = `courses/${courseId}/lessons/${lessonId}/${filename}`;
          const { publicUrl, storagePath } = await moveFromTmpOrThrow(uid!, module.content.videoPath, destPath);
          videoUrl = publicUrl;
          videoStoragePath = storagePath;
        }
        
        const lessonData = {
          title: module.title,
          type: module.type,
          order: module.order,
          content: {
            text: module.type === 'text' ? module.content?.text || '' : null,
            videoUrl: module.type === 'video' ? videoUrl : null,
            videoStoragePath: module.type === 'video' ? videoStoragePath : null,
          },
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        };
        batch.set(lessonRef, lessonData);
      }
      
      await batch.commit();

      return {ok: true, courseId, slug, lessonIds};

    } catch (error) {
      console.error('createCourseWithModules failed:', error);
      if (error instanceof HttpsError) throw error;
      throw new HttpsError('internal', 'An unexpected error occurred while creating the course.');
    }
  }
);


/**
 * Callable: updateCourseSettings
 * Updates settings for an existing course.
 */
export const updateCourseSettings = https.onCall({ maxInstances: 5 }, async (request) => {
    const { auth, data } = request;
    const uid = auth?.uid;
    const role = await assertTeacherOrAdmin(uid);

    const payload = UpdateSettingsPayloadSchema.safeParse(data);
    if (!payload.success) {
      throw new HttpsError('invalid-argument', 'Invalid payload.', payload.error.flatten());
    }
    const { courseId, status, makePublic } = payload.data;

    const courseRef = db.collection('courses').doc(courseId);
    const courseDoc = await courseRef.get();
    
    if (!courseDoc.exists) {
        throw new HttpsError('not-found', `Course with ID ${courseId} not found.`);
    }

    // Ownership check for teachers
    if (role === 'teacher' && courseDoc.data()?.teacherId !== uid) {
        throw new HttpsError('permission-denied', 'You are not the owner of this course.');
    }

    // Status restriction for teachers
    if (role === 'teacher' && status === 'archived') {
        throw new HttpsError('permission-denied', 'Only admins can archive courses.');
    }
    
    const updateData: {[key: string]: any} = {
        updatedAt: FieldValue.serverTimestamp(),
    };

    if (status !== undefined) {
        updateData.status = status;
    }
    if (makePublic !== undefined) {
        updateData.visibility = makePublic ? 'public' : 'private';
    }

    await courseRef.update(updateData);
    
    return { ok: true };
});

/**
 * Callable: upsertModulesBatch
 * Creates, updates, or deletes lessons for a course in a batch.
 */
export const upsertModulesBatch = https.onCall({ maxInstances: 5 }, async (request) => {
    const { auth, data } = request;
    const uid = auth?.uid;
    const role = await assertTeacherOrAdmin(uid);

    const payload = UpsertModulesPayloadSchema.safeParse(data);
    if (!payload.success) {
        throw new HttpsError('invalid-argument', 'Invalid payload.', payload.error.flatten());
    }
    const { courseId, upserts = [], deletes = [] } = payload.data;

    const courseRef = db.collection('courses').doc(courseId);
    const courseDoc = await courseRef.get();

    if (!courseDoc.exists) {
        throw new HttpsError('not-found', `Course with ID ${courseId} not found.`);
    }

    if (role === 'teacher' && courseDoc.data()?.teacherId !== uid) {
        throw new HttpsError('permission-denied', 'You are not the owner of this course.');
    }

    try {
        const batch = db.batch();
        const createdIds: string[] = [];

        // Handle Upserts
        for (const module of upserts) {
            const lessonId = module.lessonId || courseRef.collection('lessons').doc().id;
            const lessonRef = courseRef.collection('lessons').doc(lessonId);
            
            if (!module.lessonId) {
                createdIds.push(lessonId);
            }

            let videoUrl: string | null = null;
            let videoStoragePath: string | null = null;
            if (module.type === 'video' && module.content?.videoPath) {
                const filename = module.content.videoPath.split('/').pop();
                const destPath = `courses/${courseId}/lessons/${lessonId}/${filename}`;
                const { publicUrl, storagePath } = await moveFromTmpOrThrow(uid!, module.content.videoPath, destPath);
                videoUrl = publicUrl;
                videoStoragePath = storagePath;
            }

            const lessonData = {
                title: module.title,
                type: module.type,
                order: module.order,
                content: {
                  text: module.type === 'text' ? module.content?.text || '' : null,
                  videoUrl: module.type === 'video' ? videoUrl : null,
                  videoStoragePath: module.type === 'video' ? videoStoragePath : null,
                },
                updatedAt: FieldValue.serverTimestamp(),
            };
            
            batch.set(lessonRef, lessonData, { merge: true });
        }

        // Handle Deletes
        for (const lessonId of deletes) {
            const lessonRef = courseRef.collection('lessons').doc(lessonId);
            batch.delete(lessonRef);
            // Note: Does not delete associated storage files to prevent accidental data loss.
            // A separate cleanup function/extension would be better for that.
        }
        
        batch.update(courseRef, { updatedAt: FieldValue.serverTimestamp() });

        await batch.commit();

        return { ok: true, createdIds: createdIds.length > 0 ? createdIds : undefined };
        
    } catch(error) {
        console.error('upsertModulesBatch failed:', error);
        if (error instanceof HttpsError) throw error;
        throw new HttpsError('internal', 'An unexpected error occurred while updating modules.');
    }
});

/**
 * Callable: withdrawFromCourse
 * Allows a user to withdraw from a course.
 */
export const withdrawFromCourse = https.onCall({ maxInstances: 10 }, async (request) => {
    const { auth, data } = request;
    const uid = auth?.uid;
    if (!uid) {
        throw new HttpsError('unauthenticated', 'User must be authenticated to withdraw.');
    }

    const payload = WithdrawFromCoursePayloadSchema.safeParse(data);
    if (!payload.success) {
        throw new HttpsError('invalid-argument', 'Invalid payload.', payload.error.flatten());
    }
    const { courseId } = payload.data;

    try {
        const batch = db.batch();

        const userEnrollmentRef = db.doc(`users/${uid}/enrollments/${courseId}`);
        batch.delete(userEnrollmentRef);

        const courseEnrollmentRef = db.doc(`courses/${courseId}/enrollments/${uid}`);
        batch.delete(courseEnrollmentRef);

        await batch.commit();

        return { ok: true, message: 'Successfully withdrawn from the course.' };
    } catch (error) {
        console.error('withdrawFromCourse failed:', error);
        throw new HttpsError('internal', 'An unexpected error occurred while withdrawing from the course.');
    }
});
