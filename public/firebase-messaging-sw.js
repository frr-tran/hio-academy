// This file must be in the public directory.

// Scripts for Firebase products are available from the CDN.
// These are the COMPAT libraries, which are designed to be used with importScripts.
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

// Your web app's Firebase configuration
const firebaseConfig = {
"apiKey": "AIzaSyArLP2ZJ5w--kCgJ0YLG7_ClwcyoU7aS80",
"authDomain": "studio-5325256781-a97f2.firebaseapp.com",
"projectId": "studio-5325256781-a97f2",
"storageBucket": "studio-5325256781-a97f2.appspot.com",
"messagingSenderId": "520232307234",
"appId": "1:520232307234:web:48be4970c734d21089987b"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging(app);

// With notification payloads, FCM shows the notification automatically when the
// page is in the background. Keep a lightweight handler only for logging and
// for any future data-only messages that might arrive.
messaging.onBackgroundMessage(function(payload) {
// For notification payloads, this may not be called; FCM handles display.
// We log for diagnostics and handle data-only messages if they ever appear.
console.log('[firebase-messaging-sw.js] Background message received', payload);

// If a data-only message arrives (no notification field), display it manually.
if (!payload.notification && payload.data) {
const notificationTitle = payload.data.title || 'Thông báo';
const notificationOptions = {
body: payload.data.body || '',
icon: payload.data.icon || '/hio-academy-logo-192.png',
data: { link: payload.data.link }
};
self.registration.showNotification(notificationTitle, notificationOptions);
}
});

// Ensure clicks open the target link when we manually show notifications for data-only cases.
// For notification payloads, fcmOptions.link is handled by the browser, but this doesn’t hurt.
self.addEventListener('notificationclick', (event) => {
event.notification.close();
const url = event.notification?.data?.link;
if (url) {
event.waitUntil(clients.openWindow(url));
}
});