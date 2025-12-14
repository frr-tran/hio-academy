import * as functions from 'firebase-functions';
import admin from 'firebase-admin';
// Dùng lại instance admin đã được initialize trong index.ts
const db = admin.firestore();
/**
 * Callable function trả về tất cả certificates của user đang đăng nhập.
 * Chạy với quyền admin, bypass Firestore Security Rules phía client.
 */
export const getMyCertificates = functions.https.onCall(async (data, context) => {
    // 1. Bắt buộc phải đăng nhập
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }
    const userId = context.auth.uid;
    console.log('[getMyCertificates] called for user', userId);
    try {
        // 2. Query Firestore với quyền admin
        const certificatesRef = db.collection('certificates');
        const query = certificatesRef
            .where('userId', '==', userId)
            .orderBy('completionDate', 'desc');
        const snapshot = await query.get();
        if (snapshot.empty) {
            return { certificates: [] };
        }
        // 3. Chuẩn hoá data trả về
        const certificates = snapshot.docs.map((doc) => {
            const docData = doc.data();
            return {
                id: doc.id,
                ...docData,
                // Chuyển Timestamp thành string để JSON hoá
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
//# sourceMappingURL=callable-certificates.js.map