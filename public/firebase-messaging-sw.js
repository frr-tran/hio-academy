// Use the compat libraries for service worker
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

// This is the config from your /src/firebase/config.ts
const firebaseConfig = {
  "projectId": "studio-5325256781-a97f2",
  "appId": "1:520232307234:web:48be4970c734d21089987b",
  "apiKey": "AIzaSyArLP2ZJ5w--kCgJ0YLG7_ClwcyoU7aS80",
  "authDomain": "studio-5325256781-a97f2.firebaseapp.com",
  "storageBucket": "studio-5325256781-a97f2.appspot.com",
  "messagingSenderId": "520232307234"
};

const app = firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);

  const notificationTitle = payload.notification.title || 'New Message';
  const notificationOptions = {
    body: payload.notification.body || '',
    icon: payload.notification.icon || '/hioacademylogo.png', // Default icon
    data: {
      link: payload.fcmOptions?.link || '/'
    }
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/';
  event.waitUntil(clients.openWindow(link));
});
