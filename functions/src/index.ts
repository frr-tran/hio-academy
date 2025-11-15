'use server';
import admin from "firebase-admin";
import { onDocumentCreated, FirestoreEvent } from "firebase-functions/v2/firestore";
import { QueryDocumentSnapshot } from "firebase-admin/firestore";

admin.initializeApp();

const db = admin.firestore();

// A mapping of language codes to translation keys for notifications.
const translations: Record<string, Record<string, string>> = {
    "vi": {
        "notif_new_comment_title": "Bình luận mới trong khóa học của bạn",
        "notif_new_comment_message": "{userName} đã bình luận về \"{courseTitle}\".",
        "notif_reply_comment_title": "Có người trả lời bình luận của bạn",
        "notif_reply_comment_message": "{userName} đã trả lời bình luận của bạn trong khóa học \"{courseTitle}\".",
        "notif_test_title": "Thông báo thử nghiệm",
        "notif_test_message": "Chào {userName}, đây là một thông báo thử nghiệm từ HioAcademy!",
    },
    "en": {
        "notif_new_comment_title": "New Comment on Your Course",
        "notif_new_comment_message": "{userName} commented on \"{courseTitle}\".",
        "notif_reply_comment_title": "New Reply to Your Comment",
        "notif_reply_comment_message": "{userName} replied to your comment in \"{courseTitle}\".",
        "notif_test_title": "Test Notification",
        "notif_test_message": "Hello {userName}, this is a test notification from HioAcademy!",
    },
};

/**
 * Gets the user's preferred language from their profile.
 * Defaults to 'vi' if not set.
 */
async function getUserLanguage(userId: string): Promise<string> {
    try {
        const userDoc = await db.collection("users").doc(userId).get();
        if (userDoc.exists) {
            return userDoc.data()?.language || "vi";
        }
        return "vi";
    } catch (error) {
        console.error(`Failed to get language for user ${userId}`, error);
        return "vi";
    }
}

/**
 * Localizes a notification message based on the user's language.
 */
function localize(
    key: string,
    params: Record<string, string>,
    lang: string,
): string {
    const langSet = translations[lang] || translations.en;
    let message = langSet[key] || key;
    for (const [paramKey, paramValue] of Object.entries(params)) {
        message = message.replace(`{${paramKey}}`, paramValue);
    }
    return message;
}


export const sendNotificationOnCreate = onDocumentCreated("notifications/{notificationId}", async (event: FirestoreEvent<QueryDocumentSnapshot | undefined>) => {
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
    const userNotificationsCol = db.collection('users').doc(userId).collection('notifications');
    await userNotificationsCol.add(notification);
    
    // Delete the original document from the root collection
    await snap.ref.delete();


    // Get user's language preference
    const userLang = await getUserLanguage(userId);

    // Localize title and message
    const title = localize(
        notification.titleKey,
        notification.messageParams,
        userLang,
    );
    const body = localize(
        notification.messageKey,
        notification.messageParams,
        userLang,
    );
    const link = notification.link;

    // Get FCM tokens for the user
    const tokensSnapshot = await db.collection("fcmTokens")
        .where("userId", "==", userId).get();

    if (tokensSnapshot.empty) {
        console.log("No FCM tokens found for user:", userId);
        return;
    }

    const tokens = tokensSnapshot.docs.map((doc: QueryDocumentSnapshot) => doc.data().token);

    if (tokens.length === 0) {
        console.log("Token list is empty for user:", userId);
        return;
    }

    // Construct the FCM payload
    const payload: admin.messaging.MulticastMessage = {
        tokens,
        notification: {
            title,
            body,
            imageUrl: "https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.appspot.com/o/hioacademylogo.png?alt=media&token=11f03421-96e7-4998-9e58-3e1f5486baf9",
        },
        data: {
            link,
        },
        webpush: {
            notification: {
                icon: "https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.appspot.com/o/hioacademylogo.png?alt=media&token=11f03421-96e7-4998-9e58-3e1f5486baf9"
            },
            fcmOptions: {
              link,
            },
        },
        apns: {
            payload: {
                aps: {
                    'content-available': 1,
                }
            }
        },
        android: {
            priority: 'high'
        },
    };

    // Send messages to all tokens.
    try {
        const response = await admin.messaging().sendEachForMulticast(payload);
        console.log("Successfully sent message:", response);

        const invalidTokens: string[] = [];
        response.responses.forEach((result, index) => {
            const error = result.error;
            if (error) {
                console.error(
                    "Failure sending notification to",
                    tokens[index],
                    error,
                );
                if (
                    error.code === "messaging/invalid-registration-token" ||
                    error.code === "messaging/registration-token-not-registered"
                ) {
                    invalidTokens.push(tokens[index]);
                }
            }
        });
        
        if (invalidTokens.length > 0) {
            console.log("Deleting invalid tokens:", invalidTokens);
            const batch = db.batch();
            invalidTokens.forEach(token => {
                const tokenDocRef = db.collection("fcmTokens").doc(token);
                batch.delete(tokenDocRef);
            });
            await batch.commit();
        }

    } catch (error) {
        console.error("Error sending message:", error);
    }
});
