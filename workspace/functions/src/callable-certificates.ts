
import * as functions from 'firebase-functions';
import admin from 'firebase-admin';

// Use the admin instance initialized in index.ts
const db = admin.firestore();

/**
 * A callable function to fetch all certificates for the currently authenticated user.
 * This function runs with admin privileges on the server, bypassing client-side security rules.
 */
export const getMyCertificates = functions.https.onCall(async (data, context) => {
    // 1. Authentication Check: Ensure the user is authenticated.
    if (!context.auth) {
        throw new functions.https.HttpsError(
            'unauthenticated',
            'The function must be called while authenticated.'
        );
    }
    const userId = context.auth.uid;
    console.log('[getMyCertificates] called for user', userId);

    try {
        // 2. Query Firestore with admin privileges from the top-level collection.
        const certificatesRef = db.collection('certificates');
        const query = certificatesRef.where('userId', '==', userId).orderBy('completionDate', 'desc');

        const snapshot = await query.get();

        if (snapshot.empty) {
            return { certificates: [] }; // Return an empty array if no certificates are found.
        }

        // 3. Process and return the data, converting Timestamps to ISO strings for JSON serialization.
        const certificates = snapshot.docs.map(doc => {
            const docData = doc.data();
            return {
                id: doc.id,
                ...docData,
                completionDate: docData.completionDate?.toDate?.().toISOString?.() ?? null,
                createdAt: docData.createdAt?.toDate?.().toISOString?.() ?? null,
            };
        });

        return { certificates };
    } catch (error) {
        console.error('Error fetching certificates for user:', userId, error);
        // Throw a generic error to the client.
        throw new functions.https.HttpsError(
            'internal',
            'An error occurred while fetching certificates.'
        );
    }
});
