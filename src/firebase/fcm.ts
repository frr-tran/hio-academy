'use client';

import { getMessaging, getToken } from 'firebase/messaging';
import { getFirestore, doc, setDoc, serverTimestamp, Firestore } from 'firebase/firestore';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { firebaseConfig } from './config';


// Function to setup Firebase Cloud Messaging
export const setupFCM = async (userId: string) => {
    // Ensure Firebase is initialized
    const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    const firestore: Firestore = getFirestore(app);

    // Check if Notification API is supported by the browser
    if (typeof window !== 'undefined' && 'Notification' in window) {
        try {
            const permission = await Notification.requestPermission();

            if (permission === 'granted') {
                const messaging = getMessaging(app);
                const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

                if (!vapidKey) {
                    console.error("VAPID key is not configured in environment variables (NEXT_PUBLIC_FIREBASE_VAPID_KEY).");
                    return;
                }

                const fcmToken = await getToken(messaging, { vapidKey });

                if (fcmToken) {
                    // Save the token to Firestore
                    const tokenDocRef = doc(firestore, 'fcmTokens', fcmToken);
                    await setDoc(tokenDocRef, {
                        userId,
                        token: fcmToken,
                        osType: 'Web', // Identifier for web-based tokens
                        createdAt: serverTimestamp(),
                    });
                } else {
                    console.warn("No registration token available. Request permission to generate one.");
                }
            } else {
                console.log('Notification permission denied.');
            }
        } catch (error) {
            console.error('An error occurred while setting up FCM:', error);
        }
    }
};
