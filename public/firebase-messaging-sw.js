// This file must be in the public folder.

// Import the Firebase app and messaging libraries.
// v9 compat scripts are used for simpler API in service worker.
self.importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-app-compat.js');
self.importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-messaging-compat.js');

// Initialize the Firebase app in the service worker with your project's config.
const firebaseConfig = {
  apiKey: "AIzaSyArLP2ZJ5w--kCgJ0YLG7_ClwcyoU7aS80",
  authDomain: "studio-5325256781-a97f2.firebaseapp.com",
  projectId: "studio-5325256781-a97f2",
  storageBucket: "studio-5325256781-a97f2.appspot.com",
  messagingSenderId: "520232307234",
  appId: "1:520232307234:web:48be4970c734d21089987b"
};

firebase.initializeApp(firebaseConfig);

// Retrieve an instance of Firebase Messaging so that it can handle background messages.
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);

  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: payload.notification.icon,
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
