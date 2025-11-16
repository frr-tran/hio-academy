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

// Data-only handler: always show a notification from payload.data
messaging.onBackgroundMessage(function(payload) {
  // Expecting data-only payload: { data: { title, body, icon, link } }
  const title = payload.data?.title || 'Notification';
  const options = {
    body: payload.data?.body || '',
    icon: payload.data?.icon || '/hio-academy-logo-192.png',
    data: { link: payload.data?.link }
  };

  self.registration.showNotification(title, options);
});

// Ensure clicks open the target link (from data.link)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification?.data?.link || '/';
  event.waitUntil((async () => {
    // Focus an open client with same origin if exists; otherwise open.
    const allClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = allClients.find(c => new URL(c.url).origin === self.location.origin);
    if (client) {
      client.focus();
      if (url && new URL(url, self.location.origin).href !== client.url) {
        client.navigate(url);
      }
      return;
    }
    if (url) await clients.openWindow(url);
  })());
});