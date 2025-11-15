// Import the Firebase app and messaging packages
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';

// Your web app's Firebase configuration
const firebaseConfig = {
  projectId: "studio-5325256781-a97f2",
  appId: "1:520232307234:web:48be4970c734d21089987b",
  storageBucket: "studio-5325256781-a97f2.appspot.com",
  apiKey: "AIzaSyArLP2ZJ5w--kCgJ0YLG7_ClwcyoU7aS80",
  authDomain: "studio-5325256781-a97f2.firebaseapp.com",
  messagingSenderId: "520232307234"
};


// Initialize Firebase
const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

onBackgroundMessage(messaging, (payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);

  // Customize notification here
  const notificationTitle = payload.notification?.title || 'New Message';
  const notificationOptions = {
    body: payload.notification?.body || '',
    icon: payload.notification?.icon || '/hio-icon.png', // A default icon
    data: {
      link: payload.fcmOptions?.link || payload.data?.link, // Handle link from both direct payload and fcmOptions
    },
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// Optional: Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link;
  if (link) {
    event.waitUntil(clients.openWindow(link));
  }
});
