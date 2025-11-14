"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendNotificationOnCreate = void 0;
const firestore_1 = require("firebase-functions/v2/firestore");
const admin = require("firebase-admin");
admin.initializeApp();
const db = admin.firestore();
// A mapping of language codes to translation keys for notifications.
const translations = {
    "vi": {
        "notif_new_comment_title": "Bình luận mới trong khóa học của bạn",
        "notif_new_comment_message": "{userName} đã bình luận về \"{courseTitle}\".",
        "notif_reply_comment_title": "Có người trả lời bình luận của bạn",
        "notif_reply_comment_message": "{userName} đã trả lời bình luận của bạn trong khóa học \"{courseTitle}\".",
    },
    "en": {
        "notif_new_comment_title": "New Comment on Your Course",
        "notif_new_comment_message": "{userName} commented on \"{courseTitle}\".",
        "notif_reply_comment_title": "New Reply to Your Comment",
        "notif_reply_comment_message": "{userName} replied to your comment in \"{courseTitle}\".",
    },
};
/**
 * Gets the user's preferred language from their profile.
 * Defaults to 'vi' if not set.
 */
async function getUserLanguage(userId) {
    var _a;
    try {
        const userDoc = await db.collection("users").doc(userId).get();
        if (userDoc.exists) {
            return ((_a = userDoc.data()) === null || _a === void 0 ? void 0 : _a.language) || "vi";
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
    for (const [paramKey, paramValue] of Object.entries(params)) {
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
    // Get user's language preference
    const userLang = await getUserLanguage(userId);
    // Localize title and message
    const title = localize(notification.titleKey, notification.messageParams, userLang);
    const body = localize(notification.messageKey, notification.messageParams, userLang);
    const link = notification.link;
    // Get FCM tokens for the user
    const tokensSnapshot = await db.collection("fcmTokens")
        .where("userId", "==", userId).get();
    if (tokensSnapshot.empty) {
        console.log("No FCM tokens found for user:", userId);
        return;
    }
    const tokens = tokensSnapshot.docs.map((doc) => doc.data().token);
    if (tokens.length === 0) {
        console.log("Token list is empty for user:", userId);
        return;
    }
    // Construct the FCM payload
    const payload = {
        notification: {
            title,
            body,
        },
        webpush: {
            fcm_options: {
                link,
            },
            notification: {
                icon: "https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/hioacademylogo.png?alt=media&token=11f03421-96e7-4998-9e58-3e1f5486baf9",
            },
        },
        data: {
            link, // For mobile clients to handle navigation
        },
    };
    // Send messages to all tokens.
    try {
        const response = await admin.messaging().sendToDevice(tokens, payload);
        console.log("Successfully sent message:", response);
        // Clean up invalid tokens
        response.results.forEach((result, index) => {
            const error = result.error;
            if (error) {
                console.error("Failure sending notification to", tokens[index], error);
                if (error.code === "messaging/invalid-registration-token" ||
                    error.code === "messaging/registration-token-not-registered") {
                    const invalidToken = tokens[index];
                    db.collection("fcmTokens").doc(invalidToken).delete()
                        .then(() => console.log("Deleted invalid token:", invalidToken))
                        .catch((err) => console.error("Error deleting invalid token:", err));
                }
            }
        });
    }
    catch (error) {
        console.error("Error sending message:", error);
    }
});
//# sourceMappingURL=index.js.map