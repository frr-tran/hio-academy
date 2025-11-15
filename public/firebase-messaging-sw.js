// Import the Firebase app and messaging services
import { initializeApp } from "firebase/app";
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw";

// Your web app's Firebase configuration
const firebaseConfig = {
  "projectId": "studio-5325256781-a97f2",
  "appId": "1:520232307234:web:48be4970c734d21089987b",
  "apiKey": "AIzaSyArLP2ZJ5w--kCgJ0YLG7_ClwcyoU7aS80",
  "authDomain": "studio-5325256781-a97f2.firebaseapp.com",
  "storageBucket": "studio-5325256781-a97f2.appspot.com",
  "messagingSenderId": "520232307234"
};

const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

// This is the crucial part:
// Add an event listener to handle background messages.
onBackgroundMessage(messaging, (payload) => {
  console.log(
    "[firebase-messaging-sw.js] Received background message ",
    payload
  );
  
  // Customize the notification here
  const notificationTitle = payload.notification?.title || 'New Notification';
  const notificationOptions = {
    body: payload.notification?.body || 'You have a new message.',
    icon: payload.notification?.icon || '/favicon.ico',
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
