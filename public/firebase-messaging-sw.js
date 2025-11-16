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


// If you want to handle push notifications in the background, you need to
// set a background message handler in your service worker.
messaging.onBackgroundMessage(function(payload) {
  console.log("Message received.", payload);
  console.log('[firebase-messaging-sw.js] Received background message ', payload);

  // Customize notification here
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: payload.notification.icon || '/hio-academy-logo-192.png'
  };

  self.registration.showNotification(notificationTitle,
    notificationOptions);
});
