'use client';

import { getMessaging, getToken } from 'firebase/messaging';
import { getFirestore, doc, setDoc, serverTimestamp, Firestore } from 'firebase/firestore';
import { FirebaseApp } from 'firebase/app';


// Function to setup Firebase Cloud Messaging
export const setupFCM = async (app: FirebaseApp, firestore: Firestore, userId: string) => {

    // Check if Notification API is supported by the browser
    if (typeof window !== 'undefined' && 'Notification' in window && navigator.serviceWorker) {
        try {
            const permission = await Notification.requestPermission();

            if (permission === 'granted') {
                const messaging = getMessaging(app);
                const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

                if (!vapidKey) {
                    console.error("VAPID key is not configured in environment variables (NEXT_PUBLIC_FIREBASE_VAPID_KEY).");
                    return;
                }
                
                // Ensure the service worker is registered before getting the token.
                const swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });

                const fcmToken = await getToken(messaging, { 
                    vapidKey,
                    serviceWorkerRegistration: swRegistration
                });

                if (fcmToken) {
                    // Save the token to Firestore
                    const tokenDocRef = doc(firestore, 'fcmTokens', fcmToken);
                    await setDoc(tokenDocRef, {
                        userId,
                        token: fcmToken,
                        osType: 'Web', // Identifier for web-based tokens
                        createdAt: serverTimestamp(),
                    }, { merge: true }); // Use merge to avoid overwriting existing doc with same token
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
