# Firebase Cloud Functions Documentation

This document provides a detailed overview of the Cloud Functions deployed for the HioAcademy application.

## `sendNotificationOnCreate`

This function is the core of the application's push notification system.

- **Trigger:** Fired whenever a new document is created in the root-level `notifications` collection in Firestore.
- **Purpose:** To process, localize, and send a push notification to the target user via Firebase Cloud Messaging (FCM), and then move the notification record to the user's subcollection for archival.

### Detailed Workflow

1.  **Event Listening:** The function listens for the `onDocumentCreated` event on the path `notifications/{notificationId}`.
2.  **Data Retrieval:** When a new document is created, the function retrieves its data. This data contains information such as `userId` (the recipient), `titleKey`, `messageKey` (keys for translation), `messageParams` (variables for the content), and `link` (the URL to open on notification click).
3.  **Document Move:** Immediately, the function copies this notification document into the corresponding user's `notifications` subcollection (at the path `users/{userId}/notifications`). It then deletes the original document from the root-level `notifications` collection. This mechanism acts as a queue for processing notifications.
4.  **Localization:**
    - The function calls `getUserLanguage(userId)` to query Firestore and get the user's preferred language ('vi' or 'en').
    - It then uses the `localize()` function to translate the `titleKey` and `messageKey` into human-readable text in the user's language, filling in any variables from `messageParams`.
5.  **FCM Token Retrieval:** The function queries the `fcmTokens` collection to find all valid FCM registration tokens belonging to the given `userId`.
6.  **Sending the Notification:**
    - It creates a payload for FCM containing the localized title and body.
    - It uses `admin.messaging().sendEachForMulticast()` to send the notification to all of the user's registered devices.
7.  **Invalid Token Cleanup:** After sending, the function checks the response from FCM. If any tokens are reported as invalid (e.g., the user has uninstalled the app), the function automatically deletes those tokens from the `fcmTokens` collection to prevent future sends to them.

### Helper Functions

- **`getUserLanguage(userId: string): Promise<string>`**
  - **Purpose:** To get a user's language setting from their profile in Firestore (`/users/{userId}`).
  - **Returns:** Returns the language code (`'vi'` or `'en'`). Defaults to `'vi'` if no setting is found.

- **`localize(key: string, params: Record<string, string>, lang: string): string`**
  - **Purpose:** To translate a given key into a complete text string based on the provided language.
  - **Operation:** It finds the translation corresponding to the `key` in the `translations` object, then replaces any placeholder variables (e.g., `{userName}`) with values from the `params` object.
