'use client';
import { getStorage, ref, uploadBytesResumable, getDownloadURL, FirebaseStorage } from "firebase/storage";
import { initializeFirebase } from '@/firebase';

let storage: FirebaseStorage;

function ensureFirebaseInitialized() {
  if (!storage) {
    const services = initializeFirebase();
    storage = services.storage;
  }
}

/**
 * Uploads a file to a specified path in Firebase Storage.
 * @param file The file to upload.
 * @param path The folder path within the storage bucket (e.g., 'course-thumbnails').
 * @param onProgress Optional callback to track upload progress (0-100).
 * @returns A promise that resolves with the public download URL of the file.
 */
export function uploadFile(
  file: File,
  path: string,
  onProgress?: (progress: number) => void
): Promise<string> {
  ensureFirebaseInitialized();

  // Temporary log for debugging storage configuration
  console.log('[Firebase Storage Upload] Configuration Check:');
  console.log('  - Bucket:', storage.app.options.storageBucket);
  console.log('  - Target Path:', path);
  console.log('  - File Name:', file.name);

  return new Promise((resolve, reject) => {
    const storagePath = `${path}/${Date.now()}-${file.name}`;
    const storageRef = ref(storage, storagePath);
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on('state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        if (onProgress) {
          onProgress(progress);
        }
      },
      (error) => {
        console.error("Upload failed:", error);
        reject(error);
      },
      async () => {
        try {
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(downloadURL);
        } catch (error) {
          console.error("Failed to get download URL:", error);
          reject(error);
        }
      }
    );
  });
}
