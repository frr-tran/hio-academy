
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMyCertificatesV2 = exports.getMyCertificates = exports.onProductCreate = exports.sendNotificationOnCreate = void 0;
const admin = __importStar(require("firebase-admin"));
const functions = __importStar(require("firebase-functions/v1"));
const firestore_1 = require("firebase-functions/v2/firestore");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
// This file might be initialized multiple times if imported in different places,
// which is fine as long as we guard against re-initialization.
if (!admin.apps.length) {
    try {
        admin.initializeApp();
    }
    catch (e) {
        console.error('Firebase admin initialization error', e);
    }
}
// Get the initialized Firestore instance ONCE.
const db = admin.firestore();
// A mapping of language codes to translation keys for notifications.
const translations = {
    vi: {
        notif_new_comment_title: "Bình luận mới trong khóa học của bạn",
        notif_new_comment_message: '{userName} đã bình luận về "{courseTitle}".',
        notif_reply_comment_title: "Có người trả lời bình luận của bạn",
        notif_reply_comment_message: '{userName} đã trả lời bình luận của bạn trong khóa học "{courseTitle}".',
        notif_test_title: "Thông báo thử nghiệm",
        notif_test_message: "Chào {userName}, đây là một thông báo thử nghiệm từ HioAcademy!",
    },
    en: {
        notif_new_comment_title: "New Comment on Your Course",
        notif_new_comment_message: '{userName} commented on "{courseTitle}".',
        notif_reply_comment_title: "New Reply to Your Comment",
        notif_reply_comment_message: '{userName} replied to your comment in "{courseTitle}".',
        notif_test_title: "Test Notification",
        notif_test_message: "Hello {userName}, this is a test notification from HioAcademy!",
    },
};
/**
 * Gets the user's preferred language from their profile.
 * Defaults to 'vi' if not set.
 */
async function getUserLanguage(userId) {
    try {
        const userDoc = await db.collection("users").doc(userId).get();
        if (userDoc.exists) {
            return userDoc.data()?.language || "vi";
        }
        return "vi";
    }
    catch (error) {
        console.error(`Failed to get language for user ${userId}`, error);
        return "vi";
    }
}
/**
 * Localizes a notification message based on the user's language.
 */
function localize(key, params, lang) {
    const langSet = translations[lang] || translations.en;
    let message = langSet[key] || key;
    for (const [paramKey, paramValue] of Object.entries(params || {})) {
        message = message.replace(`{${paramKey}}`, paramValue);
    }
    return message;
}
exports.sendNotificationOnCreate = (0, firestore_1.onDocumentCreated)("notifications/{notificationId}", async (event) => {
    const snap = event.data;
    if (!snap) {
        console.log("No data associated with the event");
        return;
    }
    const notification = snap.data();
    const userId = notification.userId;
    if (!userId) {
        console.log("No userId found in the notification document");
        return;
    }
    // Move the created document to the user's subcollection
    const userNotificationsCol = db
        .collection("users")
        .doc(userId)
        .collection("notifications");
    await userNotificationsCol.add(notification);
    // Delete the original document from the root collection
    await snap.ref.delete();
    // Get user's language preference
    const userLang = await getUserLanguage(userId);
    // Localize title and message
    const title = localize(notification.titleKey, notification.messageParams, userLang);
    const body = localize(notification.messageKey, notification.messageParams, userLang);
    // Prefer an app-hosted icon to avoid CORS/token issues
    const icon = "https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/icon-app-512.png?alt=media&token=a9c76ddb-42c8-4c2a-acd6-addb5ea1a545";
    // Link to open when clicking notification
    const link = notification.link ||
        "https://studio--studio-5325256781-a97f2.us-central1.hosted.app/";
    // Get FCM tokens for the user
    const tokensSnapshot = await db
        .collection("fcmTokens")
        .where("userId", "==", userId)
        .get();
    if (tokensSnapshot.empty) {
        console.log("No FCM tokens found for user:", userId);
        return;
    }
    const tokenDocs = tokensSnapshot.docs;
    const tokens = tokenDocs
        .map((doc) => doc.data().token)
        .filter(Boolean);
    if (tokens.length === 0) {
        console.log("Token list is empty for user:", userId);
        return;
    }
    // DATA-ONLY payload: no 'notification' field
    const payload = {
        tokens,
        data: {
            title,
            body,
            icon,
            link,
        },
        webpush: {
            // Optional headers (e.g., TTL). No fcmOptions.link needed since we handle clicks in SW.
            headers: {
                TTL: "60",
            },
        },
        apns: {
            payload: {
                aps: {
                    // Background update; not strictly needed for web, but harmless.
                    "content-available": 1,
                },
            },
        },
        android: {
            priority: "high",
        },
    };
    try {
        const response = await admin.messaging().sendEachForMulticast(payload);
        console.log("Successfully sent message:", response);
        const invalidTokens = [];
        response.responses.forEach((result, index) => {
            const error = result.error;
            if (error) {
                console.error("Failure sending notification to", tokens[index], error);
                if (error.code === "messaging/invalid-registration-token" ||
                    error.code === "messaging/registration-token-not-registered") {
                    invalidTokens.push(tokens[index]);
                }
            }
        });
        if (invalidTokens.length > 0) {
            console.log("Deleting invalid tokens:", invalidTokens);
            const batch = db.batch();
            // Delete by matching field token (handles case where docId != token)
            invalidTokens.forEach((bad) => {
                const match = tokenDocs.find((d) => d.data().token === bad);
                if (match)
                    batch.delete(match.ref);
            });
            await batch.commit();
        }
    }
    catch (error) {
        console.error("Error sending message:", error);
    }
});
exports.onProductCreate = (0, firestore_1.onDocumentCreated)("products/{productId}", (event) => {
    const snapshot = event.data;
    if (!snapshot) {
        firebase_functions_1.logger.log("No data associated with the event");
        return;
    }
    const data = snapshot.data();
    const productName = data.name;
    firebase_functions_1.logger.log(`A new product was created: ${productName} (ID: ${event.params.productId})`);
    // TODO: Add more logic here, e.g., send a notification to admins
});
// ✅ Gen1 callable function (kept for reference, but V2 is preferred)
const getMyCertificatesHandler = async (data, context) => {
    // 1. Authentication Check
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "The function must be called while authenticated.");
    }
    const userId = context.auth.uid;
    try {
        // 2. Query Firestore from the top-level 'certificates' collection
        const certificatesRef = db.collection("certificates");
        const query = certificatesRef
            .where("userId", "==", userId)
            .orderBy("completionDate", "desc");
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
        console.error("Error fetching certificates for user:", userId, error);
        throw new functions.https.HttpsError("internal", "An error occurred while fetching certificates.");
    }
};
// Export with the specified region
exports.getMyCertificates = functions.region("us-central1").https.onCall(getMyCertificatesHandler);
// ✅ Gen2 callable function (NEW)
exports.getMyCertificatesV2 = (0, https_1.onCall)({ region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "The function must be called while authenticated.");
    }
    const userId = request.auth.uid;
    try {
        const snapshot = await db
            .collection("certificates")
            .where("userId", "==", userId)
            .orderBy("completionDate", "desc")
            .get();
        const certificates = snapshot.docs.map((doc) => {
            const docData = doc.data();
            return {
                id: doc.id,
                ...docData,
                completionDate: docData.completionDate?.toDate?.().toISOString?.() ?? null,
                createdAt: docData.createdAt?.toDate?.().toISOString?.() ?? null,
            };
        });
        return { certificates };
    }
    catch (error) {
        console.error("Error fetching certificates for user:", userId, error);
        throw new https_1.HttpsError("internal", "An error occurred while fetching certificates.");
    }
});
//# sourceMappingURL=index.js.map
