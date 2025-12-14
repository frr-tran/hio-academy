
import * as functions from 'firebase-functions';
import admin from 'firebase-admin';

// The admin SDK is initialized in index.ts. We can directly use it here.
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

    try {
        // 2. Query Firestore with admin privileges.
        const certificatesRef = db.collection('certificates');
        // Note: Composite indexes are required for this query in production.
        const query = certificatesRef.where('userId', '==', userId).orderBy('completionDate', 'desc');

        const snapshot = await query.get();

        if (snapshot.empty) {
            return { certificates: [] }; // Return an empty array if no certificates are found.
        }

        // 3. Process and return the data.
        const certificates = snapshot.docs.map(doc => {
            const docData = doc.data() as any;
            // Firestore Timestamps need to be converted for JSON serialization.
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

    