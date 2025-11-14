// Scripts for Firebase products
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

// Your web app's Firebase configuration
const firebaseConfig = {
  "projectId": "studio-5325256781-a97f2",
  "appId": "1:520232307234:web:48be4970c734d21089987b",
  "apiKey": "AIzaSyArLP2ZJ5w--kCgJ0YLG7_ClwcyoU7aS80",
  "authDomain": "studio-5325256781-a97f2.firebaseapp.com",
  "storageBucket": "studio-5325256781-a97f2.appspot.com",
  "messagingSenderId": "520232307234"
};


// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Retrieve an instance of Firebase Messaging so that it can handle background messages.
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log(
    '[firebase-messaging-sw.js] Received background message ',
    payload
  );
  
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: payload.notification.image
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
