import * as functions from 'firebase-functions';
/**
 * Creates a callable function to fetch a user's certificates.
 * This function is designed to receive an initialized Firestore instance.
 * @param db The initialized Firestore instance from firebase-admin.
 * @returns A callable Cloud Function.
 */
export function createGetMyCertificatesFunction(db) {
    return functions.https.onCall(async (data, context) => {
        // 1. Authentication Check
        if (!context.auth) {
            throw new functions.https.HttpsError('unauthenticated', 'The function must be called while authenticated.');
        }
        const userId = context.auth.uid;
        try {
            // 2. Query Firestore with admin privileges
            const certificatesRef = db.collection('certificates');
            const query = certificatesRef
                .where('userId', '==', userId)
                .orderBy('completionDate', 'desc');
            const snapshot = await query.get();
            if (snapshot.empty) {
                return { certificates: [] };
            }
            // 3. Normalize data for the client
            const certificates = snapshot.docs.map((doc) => {
                const docData = doc.data();
                return {
                    id: doc.id,
                    ...docData,
                    // Convert Timestamps to ISO strings for JSON serialization
                    completionDate: docData.completionDate?.toDate?.().toISOString?.() ?? null,
                    createdAt: docData.createdAt?.toDate?.().toISOString?.() ?? null,
                };
            });
            return { certificates };
        }
        catch (error) {
            console.error('Error fetching certificates for user:', userId, error);
            throw new functions.https.HttpsError('internal', 'An error occurred while fetching certificates.');
        }
    });
}
//# sourceMappingURL=callable-certificates.js.map