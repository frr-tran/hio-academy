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

        const getBilingualValue = (field: any): string => {
            if (!field) return '';
            if (typeof field === 'string') return field;
            if (typeof field === 'object' && field !== null) {
                return field.vi || field.en || '';
            }
            return '';
        };

        const answerBlocks: any[] = [];
        if (Array.isArray(submission.answers)) {
            submission.answers.forEach((ans, index) => {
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
            const initialSubmissionData = {
                userId: userId,
                courseId: courseId,
                flowId: flowId,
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

        // STEP 3: CHECK 'BEFORE-ENROLL' TRIGGER GROUP
        let allBeforeEnrollActionsMet = true;
        const beforeEnrollTriggerIndex = updatedTriggerGroups.findIndex((tg: any) => tg.triggerType === 'before-enroll');

        if (beforeEnrollTriggerIndex > -1) {
            const beforeEnrollTrigger = updatedTriggerGroups[beforeEnrollTriggerIndex];
            for (let i = 0; i < beforeEnrollTrigger.actions.length; i++) {
                const action = beforeEnrollTrigger.actions[i];
                // Only re-check if status is not already a final "passed" state.
                if (action.status !== 'passed' && action.status !== 'approved' && action.status !== 'auto-passed') {
                    const isNowCompleted = await isActionCompleted(action, userId, courseId, 'before-enroll');
                    if (isNowCompleted) {
                        logger.log(`[FLOW CHECK] Action ${action.type} (config: ${JSON.stringify(action.config)}) is now completed.`);
                        updatedTriggerGroups[beforeEnrollTriggerIndex].actions[i].status = 'passed';
                        updatedTriggerGroups[beforeEnrollTriggerIndex].actions[i].updatedAt = new Date();
                    } else {
                        allBeforeEnrollActionsMet = false;
                    }
                }
            }
        }
        
        // STEP 4: COMMIT UPDATED STATUSES
        // This is crucial for keeping the user's progress up-to-date.
        trans.update(flowSubmissionRef, { triggerGroups: updatedTriggerGroups });

        // STEP 5: DETERMINE THE OUTCOME
        if (!isEnrolled && allBeforeEnrollActionsMet) {
            logger.log(`[FLOW CHECK] All 'before-enroll' actions met. Enrolling user ${userId} in course ${courseId}.`);
            await enrollUserInCourse(userId, courseId, trans);
            return { status: 'enrolled', message: 'All pre-enrollment requirements met, user enrolled.' };
        }
        
        if (!allBeforeEnrollActionsMet) {
            const nextAction = updatedTriggerGroups[beforeEnrollTriggerIndex]?.actions.find(
                (act: any) => act.status !== 'passed' && act.status !== 'approved' && act.status !== 'auto-passed'
            );
            logger.log(`[FLOW CHECK] Not all requirements met. Next action: ${nextAction?.type}`);
            return { status: 'pending', message: 'Not all requirements met.', nextAction: nextAction ? { ...nextAction, triggerType: 'before-enroll' } : null };
        }
        
        // If we reach here, it means 'before-enroll' is done (or doesn't exist) and user is enrolled.
        // We can add logic for 'after-learning' here in the future if needed.
        logger.log(`[FLOW CHECK] Flow check completed for user ${userId}. Status is 'completed' or 'already-enrolled'.`);
        return { status: isEnrolled ? 'already-enrolled' : 'completed', message: 'All requirements met.' };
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
 * Main callable function for handling all quiz-related actions within a course flow.
 */
export const handleQuizFlow = onCall({ region: "us-central1" }, async (request) => {
    // STEP 0: AUTHENTICATION CHECK
    if (!request.auth) {
        throw new HttpsError("unauthenticated", "You must be logged in to access quizzes.");
    }
    const { uid, token } = request.auth;
    const { action, quizId, submissionId, courseId, answers: submittedAnswers } = request.data;

    switch (action) {
        // CASE 1: FETCH QUIZ DATA
        case 'getQuiz':
            if (!quizId) throw new HttpsError('invalid-argument', 'Quiz ID is required.');
            try {
                // Securely fetch quiz and any existing submission data on the server
                const quizDoc = await db.collection('quizzes').doc(quizId).get();
                if (!quizDoc.exists) throw new HttpsError('not-found', 'Quiz not found.');
                
                const submissionDoc = await db.collection('quizSubmissions').doc(`${uid}_${quizId}`).get();
                
                // Return both to the client
                return {
                    quiz: { id: quizDoc.id, ...quizDoc.data() },
                    submission: submissionDoc.exists ? submissionDoc.data() : null,
                };
            } catch (error: any) {
                logger.error(`Error getting quiz ${quizId} for user ${uid}:`, error);
                throw new HttpsError('internal', error.message);
            }

        // CASE 2: SUBMIT QUIZ ANSWERS
        case 'submitQuiz':
            if (!quizId || !submittedAnswers) throw new HttpsError('invalid-argument', 'Quiz ID and answers are required.');
            try {
                // Fetch the quiz from the server to get correct answers and config
                const quizDoc = await db.collection('quizzes').doc(quizId).get();
                if (!quizDoc.exists) throw new HttpsError('not-found', 'Quiz not found.');
                const quizData = quizDoc.data()!;

                // Grade the quiz on the server
                const allQuestions = [...(quizData.questions || []), ...(quizData.groups || []).flatMap((g: any) => g.questions)];
                const questionsWithAnswers = allQuestions.filter((q: any) => q.hasCorrectAnswer !== false);
                const totalQuestions = questionsWithAnswers.length;
                let correctAnswers = 0;
                let score: number | null = null;
                let status: string;
                
                if (quizData.enableScoring) {
                    questionsWithAnswers.forEach((question: any) => {
                        const submitted = submittedAnswers.find((ans: any) => ans.questionId === question.id);
                        if (submitted && question.type === 'single-choice' && question.options) {
                            const userAnswerIndex = parseInt(submitted.answer, 10);
                            const correctOptionIndex = question.options.findIndex((opt: any) => opt.isCorrect);
                            if (!isNaN(userAnswerIndex) && userAnswerIndex === correctOptionIndex) {
                                correctAnswers++;
                            }
                        }
                    });
                    score = totalQuestions > 0 ? (correctAnswers / totalQuestions) * 100 : 100;
                    const passed = score >= 80;
                    status = quizData.requiresApproval ? 'pending-approval' : (passed ? 'auto-passed' : 'rejected');
                } else {
                    status = 'pending-approval';
                }

                // Create the submission document
                const submissionRef = db.collection('quizSubmissions').doc(`${uid}_${quizId}`);
                const submissionData = {
                    quizId: quizId,
                    quizTitle: quizData.title,
                    userId: uid,
                    userName: token.name || 'Anonymous',
                    submittedAt: admin.firestore.FieldValue.serverTimestamp(),
                    status: status,
                    score: score,
                    requiresApproval: quizData.requiresApproval || !quizData.enableScoring,
                    courseId: courseId,
                    answers: submittedAnswers,
                    correctCount: quizData.enableScoring ? correctAnswers : null,
                    totalQuestions: quizData.enableScoring ? totalQuestions : null,
                };
                await submissionRef.set(submissionData);

                // Trigger a notification if approval is needed
                if (submissionData.requiresApproval) {
                    const notificationTriggerRef = db.collection('submissionNotifications').doc();
                    await notificationTriggerRef.set({ 
                        submissionId: submissionRef.id,
                        requiresApproval: true,
                        createdAt: admin.firestore.FieldValue.serverTimestamp(),
                    });
                }
                
                // IMPORTANT: After submission, immediately check the overall flow status
                let flowResult = null;
                if (courseId) {
                    flowResult = await _checkFlowStatusAndProceed(uid, courseId);
                }

                // Get the final submission data to return to client
                const finalSubmissionDoc = await submissionRef.get();
                const resultData = finalSubmissionDoc.exists ? finalSubmissionDoc.data() : null;
                
                // Return both submission result and flow result
                return { submission: resultData, flowResult };

            } catch (error: any) {
                logger.error(`Error submitting quiz ${quizId} for user ${uid}:`, error);
                throw new HttpsError('internal', error.message);
            }
        
        // CASE 3: ADMIN/TEACHER APPROVES A SUBMISSION
        case 'approveSubmission':
            if (!submissionId) throw new HttpsError('invalid-argument', 'Submission ID is required.');
            const userDoc = await db.collection('users').doc(uid).get();
            const userRole = userDoc.exists ? userDoc.data()?.role : null;
            if (userRole !== 'admin' && userRole !== 'teacher') {
                throw new HttpsError('permission-denied', 'You do not have permission to approve submissions.');
            }
            try {
                const submissionRef = db.collection('quizSubmissions').doc(submissionId);
                const submissionDoc = await submissionRef.get();
                if (!submissionDoc.exists) throw new HttpsError('not-found', 'Submission not found.');
                const submissionData = submissionDoc.data()!;

                // Update the submission status
                await submissionRef.update({
                    status: 'approved',
                    reviewedBy: uid,
                    reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
                });

                // Send notification to the student
                await sendStudentNotification(
                    submissionData.userId,
                    'notif_quiz_approved_title',
                    'notif_quiz_approved_message',
                    { quizTitle: typeof submissionData.quizTitle === 'string' ? submissionData.quizTitle : (submissionData.quizTitle.vi || submissionData.quizTitle.en || '') },
                    `/quiz/${submissionData.quizId}?courseId=${submissionData.courseId}`
                );

                // IMPORTANT: After approval, check the flow status for the student
                if (submissionData.courseId) {
                    return await _checkFlowStatusAndProceed(submissionData.userId, submissionData.courseId);
                }
                
                return { success: true, message: "Submission approved." };

            } catch (error: any) {
                logger.error(`Error approving submission ${submissionId}:`, error);
                throw new HttpsError('internal', error.message);
            }

        default:
            throw new HttpsError('invalid-argument', 'Invalid action specified.');
    }
});


/**
 * Handles interactions from Slack (e.g., button clicks for approvals).
 */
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
            if (!doc.exists) throw new Error(`Submission ${submissionId} not found.`);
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
            if (!doc.exists) throw new Error(`Appointment ${appointmentId} not found.`);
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

        // After updating the status, call the central flow checker
        if (newStatus && courseId && userId && newStatus === 'approved') {
            await _checkFlowStatusAndProceed(userId, courseId);
        }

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
