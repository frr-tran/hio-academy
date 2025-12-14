import * as functions from 'firebase-functions';
import admin from 'firebase-admin';
// BẮT BUỘC: đảm bảo Admin SDK được init cho file này
if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();
/**
 * Trả về danh sách certificates cho user đang đăng nhập
 */
export const getMyCertificates = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }
    const userId = context.auth.uid;
    console.log('[getMyCertificates] called by user:', userId);
    try {
        const certificatesRef = db.collection('certificates');
        const query = certificatesRef
            .where('userId', '==', userId)
            .orderBy('completionDate', 'desc');
        const snapshot = await query.get();
        const certificates = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                completionDate: data.completionDate?.toDate?.().toISOString() ?? null,
                createdAt: data.createdAt?.toDate?.().toISOString() ?? null,
            };
        });
        return { certificates };
    }
    catch (err) {
        console.error('Fetch certificates failed:', err);
        throw new functions.https.HttpsError('internal', 'An error occurred while fetching certificates.');
    }
});
//# sourceMappingURL=callable-certificates.js.map