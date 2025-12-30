
'use server';
import admin from "firebase-admin";
import { onDocumentCreated, FirestoreEvent, QueryDocumentSnapshot } from "firebase-functions/v2/firestore";
import { onCall, HttpsError, onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { defineSecret } from "firebase-functions/params";
import * as crypto from "crypto";
import axios from 'axios';


const SLACK_WEBHOOK_URL = defineSecret("SLACK_WEBHOOK_URL");
const APPOINTMENT_SLACK_WEBHOOK_URL = defineSecret("APPOINTMENT_SLACK_WEBHOOK_URL");
const SLACK_SIGNING_SECRET = defineSecret("SLACK_SIGNING_SECRET");


// This file might be initialized multiple times if imported in different places,
// which is fine as long as we guard against re-initialization.
if (!admin.apps.length) {
  try {
    admin.initializeApp();
  } catch (e) {
    console.error('Firebase admin initialization error', e);
  }
}

const db = admin.firestore();

// A mapping of language codes to translation keys for notifications.
const translations: Record<string, Record<string, string>> = {
  vi: {
    notif_new_comment_title: "Bình luận mới trong khóa học của bạn",
    notif_new_comment_message: '{userName} đã bình luận về "{courseTitle}".',
    notif_reply_comment_title: "Có người trả lời bình luận của bạn",
    notif_reply_comment_message:
      '{userName} đã trả lời bình luận của bạn trong khóa học "{courseTitle}".',
    notif_test_title: "Thông báo thử nghiệm",
    notif_test_message:
      "Chào {userName}, đây là một thông báo thử nghiệm từ HioAcademy!",
    notif_quiz_approved_title: "Bài kiểm tra của bạn đã được duyệt",
    notif_quiz_approved_message: "Bài nộp của bạn cho quiz '{quizTitle}' đã được phê duyệt.",
    notif_quiz_rejected_title: "Bài kiểm tra của bạn đã bị từ chối",
    notif_quiz_rejected_message: "Bài nộp của bạn cho quiz '{quizTitle}' đã bị từ chối. Vui lòng xem lại và thử lại.",
    notif_appointment_approved_title: "Lịch hẹn của bạn đã được xác nhận",
    notif_appointment_approved_message: "Lịch hẹn của bạn cho khóa học '{courseTitle}' đã được xác nhận.",
    notif_appointment_rejected_title: "Lịch hẹn của bạn đã bị từ chối",
    notif_appointment_rejected_message: "Lịch hẹn của bạn cho khóa học '{courseTitle}' đã bị từ chối.",
  },
  en: {
    notif_new_comment_title: "New Comment on Your Course",
    notif_new_comment_message: '{userName} commented on "{courseTitle}".',
    notif_reply_comment_title: "New Reply to Your Comment",
    notif_reply_comment_message:
      '{userName} replied to your comment in "{courseTitle}".',
    notif_test_title: "Test Notification",
    notif_test_message:
      "Hello {userName}, this is a test notification from HioAcademy!",
    notif_quiz_approved_title: "Your Quiz Submission was Approved",
    notif_quiz_approved_message: "Your submission for the quiz '{quizTitle}' has been approved.",
    notif_quiz_rejected_title: "Your Quiz Submission was Rejected",
    notif_quiz_rejected_message: "Your submission for the quiz '{quizTitle}' has been rejected. Please review and try again.",
    notif_appointment_approved_title: "Your Appointment was Confirmed",
    notif_appointment_approved_message: "Your appointment for the course '{courseTitle}' has been confirmed.",
    notif_appointment_rejected_title: "Your Appointment was Rejected",
    notif_appointment_rejected_message: "Your appointment for the course '{courseTitle}' has been rejected.",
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
  lang: string
): string {
  const langSet = translations[lang] || translations.en;
  let message = langSet[key] || key;
  for (const [paramKey, paramValue] of Object.entries(params || {})) {
    message = message.replace(`{${paramKey}}`, paramValue);
  }
  return message;
}

// Helper function to send notifications to students by creating a document in the root `notifications` collection.
async function sendStudentNotification(
    userId: string, 
    titleKey: string, 
    messageKey: string, 
    messageParams: Record<string, any>, 
    link: string
) {
    try {
        await db.collection('notifications').add({
            userId,
            titleKey,
            messageKey,
            messageParams,
            link,
            isRead: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
    } catch (error) {
        logger.error(`Failed to create notification document for user ${userId}:`, error);
    }
}

export const sendNotificationOnCreate = onDocumentCreated(
  "notifications/{notificationId}",
  async (event: FirestoreEvent<QueryDocumentSnapshot | undefined>) => {
    const snap = event.data;
    if (!snap) {
      console.log("No data associated with the event");
      return;
    }
    const notification = snap.data();

    // Check if the notification has already been processed to avoid re-sending.
    if (notification.status === 'sent' || notification.status === 'error' || notification.status === 'processed_no_token') {
        console.log(`Notification ${snap.id} already processed with status: ${notification.status}. Skipping.`);
        return;
    }

    const userId = notification.userId;
    if (!userId) {
      console.log("No userId found in the notification document");
      return;
    }
    
    // Get user's language preference
    const userLang = await getUserLanguage(userId);

    // Localize title and message
    const title = localize(
      notification.titleKey,
      notification.messageParams,
      userLang
    );
    const body = localize(
      notification.messageKey,
      notification.messageParams,
      userLang
    );

    const icon = "https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/icon-app-512.png?alt=media&token=a9c76ddb-42c8-4c2a-acd6-addb5ea1a545";

    const link =
      notification.link ||
      "https://studio--studio-5325256781-a97f2.us-central1.hosted.app/";

    // Get FCM tokens for the user
    const tokensSnapshot = await db
      .collection("fcmTokens")
      .where("userId", "==", userId)
      .get();

    if (tokensSnapshot.empty) {
      console.log("No FCM tokens found for user:", userId);
      // Mark as processed even if no tokens are found to avoid retrying
      await snap.ref.update({ status: 'processed_no_token' });
      return;
    }

    const tokenDocs = tokensSnapshot.docs;
    const tokens = tokenDocs
      .map((doc: QueryDocumentSnapshot) => doc.data().token as string)
      .filter(Boolean);

    if (tokens.length === 0) {
      console.log("Token list is empty for user:", userId);
       await snap.ref.update({ status: 'processed_no_token' });
      return;
    }

    const payload: admin.messaging.MulticastMessage = {
      tokens,
      data: {
        title,
        body,
        icon,
        link,
      },
      webpush: {
        headers: {
          TTL: "60",
        },
      },
      apns: {
        payload: {
          aps: {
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
      
      await snap.ref.update({ status: 'sent', sentAt: admin.firestore.FieldValue.serverTimestamp() });

      const invalidTokens: string[] = [];
      response.responses.forEach((result, index) => {
        const error = result.error;
        if (error) {
          console.error("Failure sending notification to", tokens[index], error);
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
        invalidTokens.forEach((bad) => {
          const match = tokenDocs.find((d) => d.data().token === bad);
          if (match) batch.delete(match.ref);
        });
        await batch.commit();
      }
    } catch (error) {
      console.error("Error sending message:", error);
      await snap.ref.update({ status: 'error', error: String(error) });
    }
  }
);

export const sendSubmissionNotificationToSlack = onDocumentCreated(
    {
        document: "submissionNotifications/{notificationId}",
        secrets: [SLACK_WEBHOOK_URL],
    },
    async (event) => {
        const snapshot = event.data;
        if (!snapshot) {
            logger.log("No data associated with the event for Slack notification.");
            return;
        }

        const notificationData = snapshot.data();
        const { submissionId, requiresApproval } = notificationData;

        if (!requiresApproval) {
            logger.log(`Submission ${submissionId} does not require approval. No Slack notification sent.`);
            return;
        }
        
        const submissionSnapshot = await db.collection('quizSubmissions').doc(submissionId).get();
        if (!submissionSnapshot.exists) {
            logger.error(`Submission document ${submissionId} not found.`);
            return;
        }
        const submission = submissionSnapshot.data()!;


        const slackWebhookUrl = SLACK_WEBHOOK_URL.value();
        if (!slackWebhookUrl) {
            logger.error("SLACK_WEBHOOK_URL is not configured.");
            return;
        }

        const submittedDate = submission.submittedAt.toDate().toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
        const appUrl = "https://studio--studio-5325256781-a97f2.us-central1.hosted.app";

        const getBilingualValue = (field: any) => {
            if (!field) return '';
            if (typeof field === 'string') return field;
            if (typeof field === 'object' && field !== null) {
              return field.vi || field.en || '';
            }
            return '';
        };

        const answerBlocks: any[] = [];
        if (Array.isArray(submission.answers)) {
            submission.answers.forEach((ans: any, index: number) => {
                let answerText = "N/A";
                if (typeof ans.answer === 'string') {
                    answerText = ans.answer;
                } else if (typeof ans.answer === 'object' && ans.answer !== null) {
                    answerText = Object.entries(ans.answer)
                        .filter(([, value]) => value === true)
                        .map(([key]) => `• Lựa chọn ${parseInt(key) + 1}`)
                        .join("\\n");
                }
                
                const questionText = getBilingualValue(ans.questionText);

                answerBlocks.push({
                    type: "divider"
                });
                answerBlocks.push({
                    type: "section",
                    text: {
                        type: "mrkdwn",
                        text: `*Question ${index + 1}:* ${questionText}`
                    }
                });
                 answerBlocks.push({
                    type: "context",
                    elements: [
                        {
                            type: "mrkdwn",
                            text: `*Answer:* ${answerText}`
                        }
                    ]
                });
            });
        }


        const slackMessage = {
            blocks: [
                {
                    type: "header",
                    text: {
                        type: "plain_text",
                        text: ":pencil2: New Quiz Submission for Approval",
                        emoji: true,
                    },
                },
                {
                    type: "section",
                    fields: [
                        { type: "mrkdwn", text: `*Student:*\n${submission.userName}` },
                        { type: "mrkdwn", text: `*Quiz:*\n${getBilingualValue(submission.quizTitle)}` },
                        { type: "mrkdwn", text: `*Submitted:*\n${submittedDate}` },
                    ],
                },
                ...answerBlocks, 
                { type: "divider" },
                {
                    type: "actions",
                    elements: [
                        {
                            type: "button",
                            text: { type: "plain_text", text: "Approve", emoji: true },
                            style: "primary",
                            value: submissionId,
                            action_id: "approve_submission_action",
                        },
                        {
                            type: "button",
                            text: { type: "plain_text", text: "Reject", emoji: true },
                            style: "danger",
                            value: submissionId,
                            action_id: "reject_submission_action",
                        },
                        {
                            type: "button",
                            text: { type: "plain_text", text: "View in App", emoji: true },
                            url: `${appUrl}/admin/submissions`,
                        },
                    ],
                },
            ],
        };

        try {
            const response = await fetch(slackWebhookUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(slackMessage),
            });

            if (!response.ok) {
                const responseText = await response.text();
                logger.error("Error sending Slack notification for quiz submission:", response.status, responseText);
            } else {
                const responseData = await response.json();
                if (responseData.ok && responseData.channel && responseData.ts) {
                    await submissionSnapshot.ref.update({
                        slackChannelId: responseData.channel,
                        slackMessageTs: responseData.ts,
                    });
                }
            }
        } catch (error) {
            logger.error("Exception when sending quiz submission to Slack:", error);
        }
    }
);

export const sendAppointmentNotificationToSlack = onDocumentCreated(
    {
      document: "appointmentNotifications/{notificationId}",
      secrets: [APPOINTMENT_SLACK_WEBHOOK_URL],
    },
    async (event) => {
      const snapshot = event.data;
      if (!snapshot) {
        logger.log("No data associated with the event for appointment Slack notification.");
        return;
      }
  
      const notificationData = snapshot.data();
      const { appointmentId } = notificationData;
  
      const appointmentSnapshot = await db.collection('appointments').doc(appointmentId).get();
      if (!appointmentSnapshot.exists) {
        logger.error(`Appointment document ${appointmentId} not found.`);
        return;
      }
      const appointment = appointmentSnapshot.data()!;
  
      const slackWebhookUrl = APPOINTMENT_SLACK_WEBHOOK_URL.value();
      if (!slackWebhookUrl) {
        logger.error("APPOINTMENT_SLACK_WEBHOOK_URL is not configured for appointments.");
        return;
      }
  
      const requestedDate = appointment.requestedSlot.toDate().toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
      const appUrl = "https://studio--studio-5325256781-a97f2.us-central1.hosted.app";
  
      const slackMessage = {
        blocks: [
          {
            type: "header",
            text: {
              type: "plain_text",
              text: ":calendar: New Appointment Request",
              emoji: true,
            },
          },
          {
            type: "section",
            fields: [
              { type: "mrkdwn", text: `*Student:*\n${appointment.studentName}` },
              { type: "mrkdwn", text: `*Course:*\n${appointment.courseTitle}` },
              { type: "mrkdwn", text: `*Requested Time:*\n${requestedDate}` },
            ],
          },
          { type: "divider" },
          {
            type: "actions",
            elements: [
              {
                type: "button",
                text: { type: "plain_text", text: "Approve", emoji: true },
                style: "primary",
                value: appointmentId,
                action_id: "approve_appointment_action",
              },
              {
                type: "button",
                text: { type: "plain_text", text: "Reject", emoji: true },
                style: "danger",
                value: appointmentId,
                action_id: "reject_appointment_action",
              },
              {
                type: "button",
                text: { type: "plain_text", text: "View in App", emoji: true },
                url: `${appUrl}/admin/appointments`,
              },
            ],
          },
        ],
      };
  
      try {
        const response = await fetch(slackWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(slackMessage),
        });
  
        if (!response.ok) {
          const responseText = await response.text();
          logger.error("Error sending Slack notification for appointment:", response.status, responseText);
        }
      } catch (error) {
        logger.error("Exception when sending appointment to Slack:", error);
      }
    }
  );


export const onProductCreate = onDocumentCreated("products/{productId}", (event) => {
  const snapshot = event.data;
  if (!snapshot) {
    logger.log("No data associated with the event");
    return;
  }
  const data = snapshot.data();
  const productName = data.name;

  logger.log(`A new product was created: ${productName} (ID: ${event.params.productId})`);

});

export const getMyCertificatesV2 = onCall({ region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new HttpsError("unauthenticated", "The function must be called while authenticated.");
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
        throw new HttpsError("internal", "An error occurred while fetching certificates.");
    }
});

export const handleSlackInteraction = onRequest({ secrets: [SLACK_SIGNING_SECRET] }, async (req, res) => {
    const signingSecret = SLACK_SIGNING_SECRET.value();
    if (!signingSecret) {
        logger.error("Slack signing secret is not configured.");
        res.status(500).send("Internal Server Error: Missing secret");
        return;
    }
    const slackSignature = req.headers["x-slack-signature"] as string;
    const requestTimestamp = Number(req.headers["x-slack-request-timestamp"]);
    const body = req.rawBody.toString();
    const hmac = crypto.createHmac("sha256", signingSecret);
    const sigBasestring = `v0:${requestTimestamp}:${body}`;
    hmac.update(sigBasestring);
    const mySignature = `v0=${hmac.digest("hex")}`;
    if (!crypto.timingSafeEqual(Buffer.from(mySignature, "utf8"), Buffer.from(slackSignature, "utf8"))) {
        logger.warn("Slack signature verification failed.");
        res.status(403).send("Forbidden");
        return;
    }
    if (req.method !== "POST") {
        res.status(405).send("Method Not Allowed");
        return;
    }
    try {
        const payload = JSON.parse(new URLSearchParams(body).get("payload") || "{}");
        if (payload.type !== "block_actions") {
            res.status(200).send();
            return;
        }
        const action = payload.actions[0];
        const actionId = action.action_id;
        const responseUrl = payload.response_url;
        const originalMessage = payload.message;
        const userWhoClicked = payload.user;

        const userDoc = await db.collection('users').where('slackId', '==', userWhoClicked.id).limit(1).get();
        const reviewerName = userDoc.empty ? userWhoClicked.name : userDoc.docs[0].data().name;
        
        let newStatus: 'approved' | 'rejected' | '' = '';
        let ref;
        let data: admin.firestore.DocumentData;
        let courseId;
        let userId;
        let quizId;

        if (actionId === "approve_submission_action" || actionId === "reject_submission_action") {
            const submissionId = action.value;
            ref = db.collection("quizSubmissions").doc(submissionId);
            const doc = await ref.get();
            if (!doc.exists)
                throw new Error(`Submission ${submissionId} not found.`);
            data = doc.data()!;
            courseId = data.courseId;
            userId = data.userId;
            quizId = data.quizId;
            newStatus = actionId === "approve_submission_action" ? 'approved' : 'rejected';

            await ref.update({
                status: newStatus,
                reviewedBy: userWhoClicked.id,
                reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
            });

             await sendStudentNotification(
                userId,
                newStatus === 'approved' ? 'notif_quiz_approved_title' : 'notif_quiz_rejected_title',
                newStatus === 'approved' ? 'notif_quiz_approved_message' : 'notif_quiz_rejected_message',
                { quizTitle: typeof data.quizTitle === 'string' ? data.quizTitle : (data.quizTitle.vi || data.quizTitle.en || '') },
                `/quiz/${quizId}?courseId=${courseId}`
            );

        } else if (actionId === "approve_appointment_action" || actionId === "reject_appointment_action") {
            const appointmentId = action.value;
            ref = db.collection("appointments").doc(appointmentId);
            const doc = await ref.get();
            if (!doc.exists)
                throw new Error(`Appointment ${appointmentId} not found.`);
            data = doc.data()!;
            courseId = data.courseId;
            userId = data.studentId;
            newStatus = actionId === "approve_appointment_action" ? 'approved' : 'rejected';
            
            const updateData: any = {
                status: newStatus,
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            };
            if (newStatus === 'approved') {
                updateData.callLink = `/call/${appointmentId}`;
            }
            await ref.update(updateData);
            
            await sendStudentNotification(
                userId,
                newStatus === 'approved' ? 'notif_appointment_approved_title' : 'notif_appointment_rejected_title',
                newStatus === 'approved' ? 'notif_appointment_approved_message' : 'notif_appointment_rejected_message',
                { courseTitle: data.courseTitle },
                `/appointment/book?courseId=${courseId}`
            );
        }

        // Logic to check flow status will be re-implemented here later.
        // For now, we focus on cleaning up the old logic.

        if (newStatus) {
            const actionsBlockIndex = originalMessage.blocks.findIndex((block: any) => block.type === 'actions');
            if (actionsBlockIndex !== -1) {
                originalMessage.blocks[actionsBlockIndex] = {
                    type: "context",
                    elements: [{ type: "mrkdwn", text: `Status updated to *${newStatus}* by ${reviewerName}.` }],
                };
            }
            await axios.post(responseUrl, {
                replace_original: "true",
                blocks: originalMessage.blocks
            });
        }
        
        res.status(200).send();
    }
    catch (error) {
        logger.error("Error handling Slack interaction:", error);
        res.status(500).send("Internal Server Error");
    }
});
