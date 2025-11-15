// Import the Firebase scripts for the compat libraries
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

// This config is intentionally left here and will be replaced by the VAPID key from the environment variables
// during the build process.
const firebaseConfig = {
  projectId: "studio-5325256781-a97f2",
  appId: "1:520232307234:web:48be4970c734d21089987b",
  storageBucket: "studio-5325256781-a97f2.appspot.com",
  apiKey: "AIzaSyArLP2ZJ5w--kCgJ0YLG7_ClwcyoU7aS80",
  authDomain: "studio-5325256781-a97f2.firebaseapp.com",
  messagingSenderId: "520232307234"
};


// Initialize the Firebase app in the service worker
firebase.initializeApp(firebaseConfig);

// Retrieve an instance of Firebase Messaging
const messaging = firebase.messaging();


messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: payload.notification.icon,
    data: {
        link: payload.fcmOptions?.link
    }
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const link = event.notification.data?.link;
    if (link) {
        event.waitUntil(clients.openWindow(link));
    }
});
