'use client';

import admin from "firebase-admin";
import { onDocumentCreated, FirestoreEvent, QueryDocumentSnapshot } from "firebase-functions/v2/firestore";
import { onCall, HttpsError, onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { defineSecret } from "firebase-functions/params";
import * as crypto from "crypto";
import axios from 'axios';
import { google } from 'googleapis';


const APPOINTMENT_SLACK_WEBHOOK_URL = defineSecret("APPOINTMENT_SLACK_WEBHOOK_URL");
const SUBMISSION_SLACK_WEBHOOK_URL = defineSecret("SUBMISSION_SLACK_WEBHOOK_URL");
const SLACK_SIGNING_SECRET = defineSecret("SLACK_SIGNING_SECRET");
const GOOGLE_CLIENT_ID = defineSecret("GOOGLE_CLIENT_ID");
const GOOGLE_CLIENT_SECRET = defineSecret("GOOGLE_CLIENT_SECRET");
const GOOGLE_REFRESH_TOKEN = defineSecret("GOOGLE_REFRESH_TOKEN");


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
    notif_appointment_approved_title: "Lịch hẹn của bạn đã được xác nhận",
    notif_appointment_approved_message: "Lịch hẹn của bạn cho khóa học '{courseTitle}' đã được xác nhận.",
    notif_appointment_rejected_title: "Lịch hẹn của bạn đã bị từ chối",
    notif_appointment_rejected_message: "Lịch hẹn của bạn cho khóa học '{courseTitle}' đã bị từ chối.",
    notif_appointment_updated_title: "Lịch hẹn của bạn đã được cập nhật",
    notif_appointment_updated_message: "Lịch hẹn của bạn cho khóa học '{courseTitle}' đã được cập nhật. Vui lòng kiểm tra lại chi tiết.",
    notif_submission_approved_title: "Bài nộp của bạn đã được duyệt",
    notif_submission_approved_message: "Bài nộp của bạn cho khóa học '{courseTitle}' đã được phê duyệt.",
    notif_submission_rejected_title: "Bài nộp của bạn cần xem lại",
    notif_submission_rejected_message: "Bài nộp của bạn cho khóa học '{courseTitle}' đã bị từ chối. Vui lòng xem lại và thử lại.",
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
    notif_appointment_approved_title: "Your Appointment was Confirmed",
    notif_appointment_approved_message: "Your appointment for the course '{courseTitle}' has been confirmed.",
    notif_appointment_rejected_title: "Your Appointment was Rejected",
    notif_appointment_rejected_message: "Your appointment for the course '{courseTitle}' has been rejected.",
    notif_appointment_updated_title: "Your Appointment Has Been Updated",
    notif_appointment_updated_message: "Your appointment for the course '{courseTitle}' has been updated. Please check the new details.",
    notif_submission_approved_title: "Your Submission Was Approved",
    notif_submission_approved_message: "Your submission for the course '{courseTitle}' has been approved.",
    notif_submission_rejected_title: "Your Submission Needs Review",
    notif_submission_rejected_message: "Your submission for the course '{courseTitle}' was rejected. Please review and try again.",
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
    messageKey: string, _messageParams: Record<string, any>, 
    link: string
) {
    try {
        await db.collection('notifications').add({
            userId,
            titleKey,
            messageKey,
            messageParams: _messageParams,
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

        // Fetch the setting details
        let appointmentSettingName = "General Appointment";
        let appointmentType = appointment.isOffline ? 'Offline' : 'Online';
        let onlineCallType = 'Internal Call';

        if (appointment.appointmentSettingId) {
            const settingSnapshot = await db.collection('appointmentSettings').doc(appointment.appointmentSettingId).get();
            if (settingSnapshot.exists) {
                const settingData = settingSnapshot.data()!;
                appointmentSettingName = typeof settingData.name === 'object' ? (settingData.name.vi || settingData.name.en) : settingData.name;
                appointmentType = settingData.type === 'offline' ? 'Offline' : 'Online';
                if (settingData.type === 'online') {
                    onlineCallType = settingData.onlineCallType === 'google-meet' ? 'Google Meet' : 'Internal Call';
                }
            }
        }

        const slackWebhookUrl = APPOINTMENT_SLACK_WEBHOOK_URL.value();
        if (!slackWebhookUrl) {
            logger.error("APPOINTMENT_SLACK_WEBHOOK_URL is not configured for appointments.");
            return;
        }
        
        const appUrl = "https://studio--studio-5325256781-a97f2.us-central1.hosted.app";
        
        const fields = [
            { type: "mrkdwn", text: `*Tên cuộc hẹn:*\n${appointmentSettingName}` },
            { type: "mrkdwn", text: `*Loại:*\n${appointmentType}` },
        ];

        if (appointmentType === 'Online') {
            fields.push({ type: "mrkdwn", text: `*Nền tảng:*\n${onlineCallType}` });
        }
        
        fields.push({ type: "mrkdwn", text: `*Học viên:*\n${appointment.studentName}` });
        fields.push({ type: "mrkdwn", text: `*Khóa học:*\n${appointment.courseTitle}` });


        if (appointment.isOffline && appointment.address) {
            fields.push({ type: "mrkdwn", text: `*Địa điểm đề xuất:*\n${appointment.address}` });
        } else {
            const requestedDate = appointment.requestedSlot.toDate().toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
            fields.push({ type: "mrkdwn", text: `*Thời gian yêu cầu:*\n${requestedDate}` });
        }

        const slackMessage = {
            blocks: [
                {
                    type: "header",
                    text: {
                        type: "plain_text",
                        text: ":calendar: Yêu cầu Lịch hẹn mới",
                        emoji: true,
                    },
                },
                {
                    type: "section",
                    fields: fields,
                },
                { type: "divider" },
                {
                    type: "actions",
                    elements: [
                        {
                            type: "button",
                            text: { type: "plain_text", text: "Duyệt", emoji: true },
                            style: "primary",
                            value: appointmentId,
                            action_id: "approve_appointment_action",
                        },
                        {
                            type: "button",
                            text: { type: "plain_text", text: "Từ chối", emoji: true },
                            style: "danger",
                            value: appointmentId,
                            action_id: "reject_appointment_action",
                        },
                        {
                            type: "button",
                            text: { type: "plain_text", text: "Xem trong App", emoji: true },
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

export const sendSubmissionNotificationToSlack = onDocumentCreated(
    {
        document: "submissionNotifications/{notificationId}",
        secrets: [SUBMISSION_SLACK_WEBHOOK_URL],
    },
    async (event) => {
        const snapshot = event.data;
        if (!snapshot) {
            logger.log("No data associated with the event for submission Slack notification.");
            return;
        }

        const notificationData = snapshot.data();
        const { submissionPath, source } = notificationData; // Include source for debugging

        if (!submissionPath) {
            logger.error("submissionPath not found in notification document.");
            return;
        }

        const submissionSnapshot = await db.doc(submissionPath).get();
        if (!submissionSnapshot.exists) {
            logger.error(`Submission document at ${submissionPath} not found.`);
            return;
        }
        const submission = submissionSnapshot.data()!;

        const userSnapshot = await db.collection('users').doc(submission.userId).get();
        const studentName = userSnapshot.exists ? userSnapshot.data()!.name : 'Unknown Student';

        const courseSnapshot = await db.collection('courses').doc(submission.courseId).get();
        const courseTitle = courseSnapshot.exists ? (courseSnapshot.data()!.title.vi || courseSnapshot.data()!.title.en) : 'Unknown Course';
        
        const templateSnapshot = await db.collection('submissionTemplates').doc(submission.templateId).get();
        const templateTitle = templateSnapshot.exists ? (templateSnapshot.data()!.title.vi || templateSnapshot.data()!.title.en) : 'Unknown Template';
        const templateData = templateSnapshot.data();

        if (templateData?.type === 'evaluation') {
            logger.log(`Submission is for an evaluation form. Skipping Slack notification for submission: ${submissionPath}`);
            return;
        }
        
        const slackWebhookUrl = SUBMISSION_SLACK_WEBHOOK_URL.value();
        if (!slackWebhookUrl) {
            logger.error("SUBMISSION_SLACK_WEBHOOK_URL is not configured.");
            return;
        }

        const appUrl = "https://studio--studio-5325256781-a97f2.us-central1.hosted.app";
        
        // --- New, Safer Block Building Logic ---
        
        const baseBlocks: any[] = [
            {
                type: "header",
                text: {
                    type: "plain_text",
                    text: ":memo: New Student Submission",
                    emoji: true,
                },
            },
            {
                type: "section",
                fields: [
                    { type: "mrkdwn", text: `*Student:*\n${studentName}` },
                    { type: "mrkdwn", text: `*Course:*\n${courseTitle}` },
                    { type: "mrkdwn", text: `*Submission:*\n${templateTitle}` },
                    { type: "mrkdwn", text: `*Submitted At:*\n${submission.submittedAt.toDate().toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" })}`},
                ],
            },
            { type: "divider" },
        ];
        
        const allFields = [...(templateData?.fields || []), ...(templateData?.fieldGroups || []).flatMap((g: any) => g.fields)];
        const qAndABlocks: any[] = [];
        
        for (const fieldId in submission.answers) {
            const fieldDefinition = allFields.find((f: any) => f.id === fieldId);
            const question = fieldDefinition ? (fieldDefinition.label.vi || fieldDefinition.label.en) : fieldId;
            let answer = submission.answers[fieldId];

            if(typeof answer === 'string' && (answer.startsWith('https://') || answer.startsWith('http://'))) {
                answer = `<${answer}|View File>`;
            }
            
            // Create a separate section for each Q&A
            qAndABlocks.push({
                type: 'section',
                text: {
                    type: 'mrkdwn',
                    text: `*${question}:*\n${answer}`
                }
            });
        }
        
        const actionBlocks: any[] = [
             { type: "divider" },
             {
                type: "actions",
                elements: [
                     {
                        type: "button",
                        text: { type: "plain_text", text: "Approve", emoji: true },
                        style: "primary",
                        value: submissionPath,
                        action_id: "approve_submission_action",
                    },
                    {
                        type: "button",
                        text: { type: "plain_text", text: "Reject", emoji: true },
                        style: "danger",
                        value: submissionPath,
                        action_id: "reject_submission_action",
                    },
                    {
                        type: "button",
                        text: { type: "plain_text", text: "View All Submissions", emoji: true },
                        url: `${appUrl}/admin/submissions`,
                    },
                ],
            },
        ];

        const slackMessage = {
            blocks: [
                ...baseBlocks,
                ...qAndABlocks,
                ...actionBlocks,
                // Add the source for debugging
                {
                    "type": "context",
                    "elements": [
                        {
                            "type": "mrkdwn",
                            "text": `Source: ${source || 'unknown'}`
                        }
                    ]
                }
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
                logger.error("Error sending Slack notification for submission:", response.status, responseText);
            }
        } catch (error) {
            logger.error("Exception when sending submission to Slack:", error);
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

// START: NEW COURSE FLOW LOGIC

/**
 * Checks if a specific action in a flow is completed by looking at the source of truth.
 * @param action The action object from the flow definition.
 * @param userId The user's ID.
 * @param courseId The course's ID.
 * @param triggerType The type of trigger this action belongs to.
 * @returns {Promise<boolean>} True if the action is completed.
 */
async function isActionCompleted(action: any, userId: string, courseId: string, triggerType: string): Promise<boolean> {
    // First, check the status in the flow submission document itself.
    // This is an optimization to avoid re-querying if we already know the status.
    if (action.status === 'passed' || action.status === 'approved' || action.status === 'auto-passed') {
        return true;
    }
    // Any other definitive status means we don't need to re-check the source.
    // Only 'not-started' or undefined status requires a re-check.
    if (action.status && action.status !== 'not-started') {
        return false;
    }

    // If status is not definitively completed, re-check from the source of truth.
    if (action.type === 'book-appointment' && action.config?.appointmentSettingId) {
        const q = db.collection('appointments')
            .where('studentId', '==', userId)
            .where('courseId', '==', courseId)
            .where('triggerType', '==', triggerType)
            .where('appointmentSettingId', '==', action.config.appointmentSettingId) // Specific check
            .where('callStatus', '==', 'passed')
            .limit(1);
        const appointmentSnapshot = await q.get();
        return !appointmentSnapshot.empty;
    }
    
    if (action.type === 'submit-work' && action.config?.submissionTemplateId) {
        const submissionId = `${userId}_${action.config.submissionTemplateId}`;
        const submissionRef = db.collection('courses').doc(courseId).collection('submissions').doc(submissionId);
        const submissionSnap = await submissionRef.get();
        if (submissionSnap.exists) {
            const status = submissionSnap.data()?.status;
            return status === 'approved' || status === 'auto-passed';
        }
    }
    
    return false;
}

/**
 * Centralized logic to check and proceed with a course flow.
 * Can be called with or without an existing transaction.
 * @param userId The user's ID.
 * @param courseId The course's ID.
 * @param transaction An optional Firestore transaction.
 */
async function _checkFlowStatusAndProceed(userId: string, courseId: string, transaction?: admin.firestore.Transaction) {
    // STEP 0: VALIDATION
    if (!userId || !courseId) {
        logger.warn('Skipping flow check due to missing userId or courseId.');
        return { status: 'error', message: 'User ID and Course ID are required.' };
    }

    logger.log(`[FLOW CHECK] Starting for user ${userId} in course ${courseId}.`);

    const mainLogic = async (trans: admin.firestore.Transaction) => {
        // STEP 1: GET CORE DATA
        const courseRef = db.collection('courses').doc(courseId);
        const courseDoc = await trans.get(courseRef);
        if (!courseDoc.exists) {
            logger.warn(`[FLOW CHECK] Course ${courseId} not found.`);
            return { status: 'error', message: 'Course not found.' };
        }

        const courseData = courseDoc.data()!;
        const flowId = courseData.courseFlowId;
        const enrollmentRef = db.collection('users').doc(userId).collection('enrollments').doc(courseId);
        const enrollmentDoc = await trans.get(enrollmentRef);
        const isEnrolled = enrollmentDoc.exists;

        // If there's no flow, enroll directly if not already enrolled.
        if (!flowId) {
            if (!isEnrolled) {
                await enrollUserInCourse(userId, courseId, trans);
                logger.log(`[FLOW CHECK] No flow found. Enrolled user ${userId} in course ${courseId}.`);
                return { status: 'enrolled', message: 'No flow, enrolled directly.' };
            }
            return { status: 'already-enrolled', message: 'No flow, already enrolled.' };
        }

        // --- Logic for courses WITH a flow ---

        // STEP 2: GET OR INITIALIZE USER'S FLOW SUBMISSION DOCUMENT
        const flowSubmissionRef = db.collection('courses').doc(courseId).collection('flowSubmissions').doc(userId);
        let flowSubmissionSnap = await trans.get(flowSubmissionRef);
        let flowSubmissionData: admin.firestore.DocumentData | undefined;

        if (!flowSubmissionSnap.exists) {
            logger.log(`[FLOW CHECK] Initializing flow submission for user ${userId} in course ${courseId}.`);
            const flowDefDoc = await db.collection('courseFlows').doc(flowId).get();
            if (!flowDefDoc.exists) {
                logger.warn(`[FLOW CHECK] Flow definition ${flowId} not found. Enrolling directly.`);
                if (!isEnrolled) await enrollUserInCourse(userId, courseId, trans);
                return { status: 'enrolled', message: 'Flow not found, enrolled directly.' };
            }
            const flowDefData = flowDefDoc.data()!;
            const now = admin.firestore.FieldValue.serverTimestamp();
            const initialSubmissionData = {
                userId: userId,
                courseId: courseId,
                flowId: flowId,
                createdAt: now,
                updatedAt: now,
                triggerGroups: flowDefData.triggerGroups.map((group: any) => ({
                    ...group,
                    actions: group.actions.map((action: any) => ({
                        ...action,
                        status: 'not-started',
                        updatedAt: null,
                    })),
                })),
            };
            trans.set(flowSubmissionRef, initialSubmissionData);
            flowSubmissionData = initialSubmissionData; // Use the newly created data
        } else {
            flowSubmissionData = flowSubmissionSnap.data()!;
        }
        
        const updatedTriggerGroups = JSON.parse(JSON.stringify(flowSubmissionData.triggerGroups)); // Deep copy to modify

        // STEP 3: SYNCHRONIZE STATUS FOR ALL TRIGGER GROUPS
        for (let tgIndex = 0; tgIndex < updatedTriggerGroups.length; tgIndex++) {
            const triggerGroup = updatedTriggerGroups[tgIndex];
            for (let actIndex = 0; actIndex < triggerGroup.actions.length; actIndex++) {
                const action = triggerGroup.actions[actIndex];
                if (action.status !== 'passed' && action.status !== 'approved' && action.status !== 'auto-passed') {
                    const isNowCompleted = await isActionCompleted(action, userId, courseId, triggerGroup.triggerType);
                    if (isNowCompleted) {
                        logger.log(`[FLOW CHECK] Action ${action.type} for trigger ${triggerGroup.triggerType} is now completed.`);
                        updatedTriggerGroups[tgIndex].actions[actIndex].status = 'passed'; // Standardize to 'passed'
                        updatedTriggerGroups[tgIndex].actions[actIndex].updatedAt = new Date();
                    }
                }
            }
        }
        
        // STEP 4: COMMIT UPDATED STATUSES
        trans.update(flowSubmissionRef, { 
            triggerGroups: updatedTriggerGroups,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        // STEP 5: DETERMINE THE OUTCOME BASED ON THE NEWLY SYNCED STATE
        
        // Check 'before-enroll' trigger
        const beforeEnrollTrigger = updatedTriggerGroups.find((tg: any) => tg.triggerType === 'before-enroll');
        if (beforeEnrollTrigger && !isEnrolled) {
            const allBeforeEnrollActionsMet = beforeEnrollTrigger.actions.every(
                (act: any) => act.status === 'passed' || act.status === 'approved' || act.status === 'auto-passed'
            );
            if (allBeforeEnrollActionsMet) {
                logger.log(`[FLOW CHECK] All 'before-enroll' actions met. Enrolling user ${userId} in course ${courseId}.`);
                await enrollUserInCourse(userId, courseId, trans);
                return { status: 'enrolled', message: 'All pre-enrollment requirements met, user enrolled.' };
            } else {
                const nextAction = beforeEnrollTrigger.actions.find(
                    (act: any) => act.status !== 'passed' && act.status !== 'approved' && act.status !== 'auto-passed'
                );
                logger.log(`[FLOW CHECK] Not all 'before-enroll' requirements met. Next action: ${nextAction?.type}`);
                return { status: 'pending', message: 'Pre-enrollment requirements pending.', nextAction: nextAction ? { ...nextAction, triggerType: 'before-enroll' } : null };
            }
        }
        
        // Check 'after-learning' trigger (only if enrolled)
        if (isEnrolled) {
            const afterLearningTrigger = updatedTriggerGroups.find((tg: any) => tg.triggerType === 'after-learning');
            if (afterLearningTrigger) {
                 const allAfterLearningActionsMet = afterLearningTrigger.actions.every(
                    (act: any) => act.status === 'passed' || act.status === 'approved' || act.status === 'auto-passed'
                );
                if (allAfterLearningActionsMet) {
                    logger.log(`[FLOW CHECK] All 'after-learning' actions met for user ${userId}.`);
                    return { status: 'completed', message: 'All after-learning requirements met.' };
                } else {
                     const nextAction = afterLearningTrigger.actions.find(
                        (act: any) => act.status !== 'passed' && act.status !== 'approved' && act.status !== 'auto-passed'
                    );
                    logger.log(`[FLOW CHECK] Not all 'after-learning' requirements met. Next action: ${nextAction?.type}`);
                    return { status: 'pending', message: 'After-learning requirements pending.', nextAction: nextAction ? { ...nextAction, triggerType: 'after-learning' } : null };
                }
            }
        }
        
        // Default outcome if no specific flow logic matches
        logger.log(`[FLOW CHECK] Flow check completed for user ${userId}. No immediate action triggered.`);
        return { status: isEnrolled ? 'already-enrolled' : 'completed', message: 'All requirements met or no pending flow.' };
    };

    // Run the main logic, wrapped in a transaction if one wasn't provided.
    if (transaction) {
        return mainLogic(transaction);
    } else {
        return db.runTransaction(mainLogic);
    }
}

/**
 * Callable function for the client to check the flow status and proceed.
 */
export const checkAndEnrollUserAfterSubmission = onCall({ region: "us-central1" }, async (request) => {
    const { userId, courseId } = request.data;
    if (!userId || !courseId) {
        throw new HttpsError('invalid-argument', 'User ID and Course ID are required.');
    }
    return await _checkFlowStatusAndProceed(userId, courseId);
});


/**
 * Helper to enroll a user in a course within a transaction.
 */
async function enrollUserInCourse(userId: string, courseId: string, transaction: admin.firestore.Transaction) {
    const userEnrollmentRef = db.doc(`users/${userId}/enrollments/${courseId}`);
    const courseEnrollmentRef = db.doc(`courses/${courseId}/enrollments/${userId}`);
    
    const enrollmentData = { courseId: courseId, enrolledAt: admin.firestore.FieldValue.serverTimestamp() };
    const courseData = { userId: userId, enrolledAt: admin.firestore.FieldValue.serverTimestamp() };
    
    transaction.set(userEnrollmentRef, enrollmentData);
    transaction.set(courseEnrollmentRef, courseData);

    logger.log(`Successfully enrolled user ${userId} into course ${courseId}.`);
}


/**
 * Handles interactions from Slack (e.g., button clicks for approvals).
 */
export const handleSlackInteraction = onRequest({ secrets: [SLACK_SIGNING_SECRET, SUBMISSION_SLACK_WEBHOOK_URL, APPOINTMENT_SLACK_WEBHOOK_URL] }, async (req, res) => {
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

        const reviewerName = userWhoClicked.name || 'An admin';
        
        let newStatusText: string = '';

        if (actionId === "approve_appointment_action" || actionId === "reject_appointment_action") {
            const appointmentId = action.value;
            const status = actionId === "approve_appointment_action" ? 'approved' : 'rejected';
            newStatusText = status;
            
            if (status === 'approved') {
                await _approveAppointment(appointmentId, reviewerName);
            } else {
                 await _rejectAppointment(appointmentId);
            }

        } else if (actionId === "approve_submission_action" || actionId === "reject_submission_action") {
            const submissionPath = action.value;
            if (!submissionPath) throw new Error("Submission path is missing from action value.");
            const ref = db.doc(submissionPath);
            const doc = await ref.get();
            if (!doc.exists) throw new Error(`Submission ${submissionPath} not found.`);
            const data = doc.data()!;
            const courseId = data.courseId;
            const userId = data.userId;
            const newStatus = actionId === "approve_submission_action" ? 'approved' : 'rejected';
            newStatusText = newStatus;
            
            const courseDoc = await db.collection('courses').doc(courseId).get();
            const courseTitle = courseDoc.exists ? (courseDoc.data()!.title.vi || courseDoc.data()!.title.en) : 'the course';

            await ref.update({
                status: newStatus,
                reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
                reviewerId: userWhoClicked.id,
            });

            // Logic to send notification to student
            await sendStudentNotification(
                userId,
                newStatus === 'approved' ? 'notif_submission_approved_title' : 'notif_submission_rejected_title',
                newStatus === 'approved' ? 'notif_submission_approved_message' : 'notif_submission_rejected_message',
                { courseTitle: courseTitle }, // Ensure courseTitle exists
                `/courses/${courseId}`
            );
             // After updating the status, call the central flow checker
            if (newStatus === 'approved' && courseId && userId) {
                await _checkFlowStatusAndProceed(userId, courseId);
            }
        }
        
        if (newStatusText) {
            const actionsBlockIndex = originalMessage.blocks.findIndex((block: any) => block.type === 'actions');
            if (actionsBlockIndex !== -1) {
                originalMessage.blocks[actionsBlockIndex] = {
                    type: "context",
                    elements: [{ type: "mrkdwn", text: `Status updated to *${newStatusText}* by ${reviewerName}.` }],
                };
            }
            await axios.post(responseUrl, {
                replace_original: "true",
                blocks: originalMessage.blocks
            });
        }
        
        res.status(200).send();
    }
    catch (error: any) {
        logger.error("Error handling Slack interaction:", error);
        
        // Safely access payload properties for error reporting
        const payload = JSON.parse(new URLSearchParams(body).get("payload") || "{}");
        if (payload?.response_url) {
            try {
                await axios.post(payload.response_url, {
                    replace_original: false, // Send as a new message in the channel
                    text: `An error occurred: ${error.message}`
                });
            } catch (slackError) {
                logger.error("Failed to send error message back to Slack:", slackError);
            }
        }
        
        res.status(500).send("Internal Server Error");
    }
});


/**
 * Updates the call status of an appointment and checks the flow.
 */
export const updateAppointmentCallStatus = onCall({ region: "us-central1" }, async (request) => {
    if (!request.auth) {
        throw new HttpsError("unauthenticated", "You must be logged in.");
    }
    const { appointmentId, callStatus, courseId, studentId } = request.data;
    if (!appointmentId || !callStatus || !courseId || !studentId) {
        throw new HttpsError("invalid-argument", "Missing required parameters.");
    }

    const appointmentRef = db.collection('appointments').doc(appointmentId);

    try {
        const appointmentDoc = await appointmentRef.get();
        if (!appointmentDoc.exists) {
            throw new HttpsError('not-found', "Appointment not found.");
        }

        // Step 1: Update the appointment status outside of a transaction.
        await appointmentRef.update({
            callStatus: callStatus,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        
        // Step 2: If the call was passed, then check the flow status.
        if (callStatus === 'passed') {
            // This function now runs its own transaction safely.
            const flowResult = await _checkFlowStatusAndProceed(studentId, courseId);
            return { success: true, status: 'updated', flowResult };
        }
        
        return { success: true, status: 'updated' };

    } catch (error) {
        logger.error(`Error updating call status for appointment ${appointmentId}:`, error);
        if (error instanceof HttpsError) {
            throw error;
        }
        throw new HttpsError("internal", "Failed to update call status.", { details: (error as Error).message });
    }
});

// New Cloud Function triggered by submission creation
export const onSubmissionCreate = onDocumentCreated(
    "courses/{courseId}/submissions/{submissionId}",
    async (event) => {
        const snapshot = event.data;
        if (!snapshot) {
            logger.log("No data associated with the event for onSubmissionCreate.");
            return;
        }

        const submissionPath = snapshot.ref.path;

        try {
            await db.collection('submissionNotifications').add({
                submissionPath: submissionPath,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                source: 'onSubmissionCreate_trigger' // Identify the source
            });
            logger.log(`Successfully created submission notification for: ${submissionPath}`);
        } catch (error) {
            logger.error(`Failed to create submission notification for ${submissionPath}:`, error);
        }
    }
);

// --- NEW CENTRALIZED APPOINTMENT APPROVAL/REJECTION FUNCTIONS ---

/**
 * Approves an appointment, generating a Meet link if necessary.
 * @param appointmentId The ID of the appointment to approve.
 * @returns {Promise<void>}
 */
async function _approveAppointment(appointmentId: string, reviewerName: string = 'System'): Promise<void> {
    logger.log(`[FUNCTION] _approveAppointment started for ID: ${appointmentId}`);
    const appointmentRef = db.collection("appointments").doc(appointmentId);
    
    logger.log(`[FUNCTION] Getting appointment doc: ${appointmentId}`);
    const appointmentDoc = await appointmentRef.get();
    if (!appointmentDoc.exists) {
        logger.error(`[FUNCTION] Appointment ${appointmentId} not found.`);
        throw new Error("Appointment not found.");
    }

    const data = appointmentDoc.data()!;
    logger.log(`[FUNCTION] Found appointment data for ${appointmentId}:`, {
        studentName: data.studentName,
        courseTitle: data.courseTitle,
        isOffline: data.isOffline,
        appointmentSettingId: data.appointmentSettingId,
    });

    const updateData: { [key: string]: any } = {
        status: 'approved',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        reviewerName,
    };

    // Check if this is an online Google Meet appointment
    if (!data.isOffline && data.appointmentSettingId) {
        const settingDoc = await db.collection('appointmentSettings').doc(data.appointmentSettingId).get();
        if (settingDoc.exists && settingDoc.data()!.onlineCallType === 'google-meet') {
            logger.log(`[FUNCTION] Google Meet appointment detected for ${appointmentId}.`);
            const oauth2Client = new google.auth.OAuth2(
                GOOGLE_CLIENT_ID.value(),
                GOOGLE_CLIENT_SECRET.value()
            );
            oauth2Client.setCredentials({ refresh_token: GOOGLE_REFRESH_TOKEN.value() });

            const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
            
            const studentDoc = await db.collection('users').doc(data.studentId).get();
            const teacherDoc = await db.collection('users').doc(data.teacherId).get();

            const event = {
                summary: `HioAcademy: ${data.courseTitle}`,
                description: `Consultation session for student ${data.studentName}.`,
                start: { dateTime: data.requestedSlot.toDate().toISOString(), timeZone: 'Asia/Ho_Chi_Minh' },
                end: { dateTime: new Date(data.requestedSlot.toDate().getTime() + 30 * 60000).toISOString(), timeZone: 'Asia/Ho_Chi_Minh' },
                attendees: [
                    { email: studentDoc.data()?.email, displayName: data.studentName },
                    { email: teacherDoc.data()?.email, displayName: teacherDoc.data()?.name, organizer: true }
                ],
                conferenceData: {
                    createRequest: { requestId: `${appointmentId}-${Date.now()}` },
                },
            };
            
            logger.log(`[FUNCTION] Creating Google Calendar event for ${appointmentId}:`, { summary: event.summary, start: event.start, end: event.end });
            
            try {
                const createdEvent = await calendar.events.insert({
                    calendarId: 'primary',
                    requestBody: event,
                    conferenceDataVersion: 1,
                });
                
                logger.log(`[FUNCTION] Google Calendar event created successfully for ${appointmentId}. Event ID: ${createdEvent.data.id}`);
                updateData.callLink = createdEvent.data.hangoutLink;
            } catch (calendarError: any) {
                 logger.error(`[FUNCTION] FAILED to create Google Calendar event for ${appointmentId}:`, calendarError.message);
                 throw new Error(`Failed to create calendar event: ${calendarError.message}`);
            }

        } else {
             logger.log(`[FUNCTION] Internal call appointment detected for ${appointmentId}. Setting internal link.`);
             updateData.callLink = `/call/${appointmentId}`; // Internal call
        }
    } else {
        logger.log(`[FUNCTION] Offline appointment detected for ${appointmentId}. Skipping call link generation.`);
    }
    
    logger.log(`[FUNCTION] Updating appointment document ${appointmentId} with data:`, updateData);
    await appointmentRef.update(updateData);
    
    logger.log(`[FUNCTION] Sending notification to student ${data.studentId} for appointment ${appointmentId}.`);
    
    // Construct the full link for the notification
    let notificationLink = `/appointment/book?courseId=${data.courseId}`;
    if (data.triggerType) {
        notificationLink += `&triggerType=${data.triggerType}`;
    }
    if (data.appointmentSettingId) {
        notificationLink += `&appointmentSettingId=${data.appointmentSettingId}`;
    }

    await sendStudentNotification(
        data.studentId,
        'notif_appointment_approved_title',
        'notif_appointment_approved_message',
        { courseTitle: data.courseTitle },
        notificationLink
    );
     logger.log(`[FUNCTION] _approveAppointment finished for ID: ${appointmentId}.`);
}

/**
 * Rejects an appointment.
 * @param appointmentId The ID of the appointment to reject.
 * @returns {Promise<void>}
 */
async function _rejectAppointment(appointmentId: string): Promise<void> {
    const appointmentRef = db.collection("appointments").doc(appointmentId);
    const appointmentDoc = await appointmentRef.get();
    if (!appointmentDoc.exists)
        throw new Error("Appointment not found.");

    const data = appointmentDoc.data()!;
    await appointmentRef.update({
        status: 'rejected',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // Construct the full link for the notification
    let notificationLink = `/appointment/book?courseId=${data.courseId}`;
    if (data.triggerType) {
        notificationLink += `&triggerType=${data.triggerType}`;
    }
    if (data.appointmentSettingId) {
        notificationLink += `&appointmentSettingId=${data.appointmentSettingId}`;
    }

    await sendStudentNotification(
        data.studentId,
        'notif_appointment_rejected_title',
        'notif_appointment_rejected_message',
        { courseTitle: data.courseTitle },
        notificationLink
    );
}


export const approveAppointmentAndCreateMeetLink = onCall({ region: "us-central1", secrets: [GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN], cors: true }, async (request) => {
    logger.log("[FUNCTION] approveAppointmentAndCreateMeetLink received request", { data: request.data, auth: request.auth ? 'Authenticated' : 'Unauthenticated' });
    
    if (!request.auth) {
        logger.error("[FUNCTION] Unauthenticated call to approveAppointmentAndCreateMeetLink.");
        throw new HttpsError("unauthenticated", "You must be logged in to approve appointments.");
    }
    const { appointmentId } = request.data;
    if (!appointmentId) {
        logger.error("[FUNCTION] Missing appointmentId.");
        throw new HttpsError("invalid-argument", "appointmentId is required.");
    }
    
    try {
        logger.log(`[FUNCTION] Calling _approveAppointment for id: ${appointmentId}`);
        await _approveAppointment(appointmentId, request.auth.token.name || 'Admin');
        logger.log(`[FUNCTION] _approveAppointment succeeded for id: ${appointmentId}.`);
        return { success: true };
    } catch (error: any) {
        logger.error(`[FUNCTION] Error in approveAppointmentAndCreateMeetLink for ${appointmentId}:`, error);
        throw new HttpsError("internal", error.message || "Failed to approve appointment.", { details: error.message });
    }
});

export const rejectAppointment = onCall({ region: "us-central1", cors: true }, async (request) => {
     if (!request.auth) {
        logger.error("[FUNCTION] Unauthenticated call to rejectAppointment.");
        throw new HttpsError("unauthenticated", "You must be logged in to reject appointments.");
    }
    const { appointmentId } = request.data;
    if (!appointmentId) {
        throw new HttpsError("invalid-argument", "appointmentId is required.");
    }
    
    try {
        await _rejectAppointment(appointmentId);
        return { success: true };
    } catch (error: any) {
        logger.error(`Error rejecting appointment ${appointmentId}:`, error);
        throw new HttpsError("internal", "Failed to reject appointment.", { details: error.message });
    }
});

export const handleSignaling = onCall({ region: "us-central1" }, async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "You must be logged in to perform this action.");
    }
  
    const { action, callId, payload } = request.data;
    if (!action || !callId) {
      throw new HttpsError("invalid-argument", "Action and callId are required.");
    }
  
    const callDocRef = db.collection("calls").doc(callId);
  
    try {
      switch (action) {
        case 'create_offer': {
            // Clean up old call data first
            const subcollections = ['offerCandidates', 'answerCandidates'];
            for (const sub of subcollections) {
                const subCollectionRef = callDocRef.collection(sub);
                const snapshot = await subCollectionRef.get();
                const batch = db.batch();
                snapshot.docs.forEach(doc => batch.delete(doc.ref));
                await batch.commit();
            }
            await callDocRef.set({ offer: payload });
            return { success: true, message: "Offer created." };
        }
  
        case 'create_answer': {
            await callDocRef.update({ answer: payload });
            return { success: true, message: "Answer created." };
        }
  
        case 'add_ice_candidate': {
          const { candidate, type } = payload;
          if (!candidate || !type) {
            throw new HttpsError("invalid-argument", "Candidate and type (offer/answer) are required.");
          }
          const collectionName = type === 'offer' ? 'offerCandidates' : 'answerCandidates';
          await callDocRef.collection(collectionName).add(candidate);
          return { success: true, message: "Candidate added." };
        }
        
        case 'hang_up': {
            const subcollections = ['offerCandidates', 'answerCandidates', 'emojis', 'sudokuGame'];
            for (const sub of subcollections) {
              const subCollectionRef = callDocRef.collection(sub);
              const snapshot = await subCollectionRef.get();
              if (!snapshot.empty) {
                const batch = db.batch();
                snapshot.docs.forEach(doc => batch.delete(doc.ref));
                await batch.commit();
              }
            }
            await callDocRef.delete();
            return { success: true, message: "Call documents cleaned up." };
        }
  
        default:
          throw new HttpsError("invalid-argument", "Invalid action specified.");
      }
    } catch (error: any) {
      logger.error(`Error in handleSignaling for action ${action} on call ${callId}:`, error);
      throw new HttpsError("internal", `Failed to handle action: ${action}.`, error.message);
    }
});
