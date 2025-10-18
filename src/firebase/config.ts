
import { initializeApp, getApps, getApp } from 'firebase/app';

export const firebaseConfig = {
  "projectId": "studio-5325256781-a97f2",
  "appId": "1:520232307234:web:48be4970c734d21089987b",
  "apiKey": "AIzaSyArLP2ZJ5w--kCgJ0YLG7_ClwcyoU7aS80",
  "authDomain": "studio-5325256781-a97f2.firebaseapp.com",
  "storageBucket": "studio-5325256781-a97f2.appspot.com",
  "messagingSenderId": "520232307234"
};

// Initialize Firebase
export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
