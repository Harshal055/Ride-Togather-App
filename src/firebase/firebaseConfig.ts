import { initializeApp, getApp, getApps, FirebaseApp } from 'firebase/app';
import { initializeAuth, getAuth, Auth } from 'firebase/auth';
import { getReactNativePersistence } from 'firebase/auth/react-native';
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import 'firebase/compat/storage';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
    measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || undefined
};

// 1. Initialize Modular App
let app: FirebaseApp;
if (getApps().length === 0) {
    app = initializeApp(firebaseConfig);
} else {
    app = getApp();
}

// 2. Initialize Modular Firestore WITH SETTINGS (Critical for Android)
// Must be done before any other Firestore usage
export const firestore = initializeFirestore(app, {
    experimentalForceLongPolling: true,
});

// 3. Initialize Compat App (for legacy db references)
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

// 4. Initialize Auth
let auth: Auth;
try {
    auth = initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage)
    });
} catch (e) {
    auth = getAuth(app);
}

// 5. Exports
export { auth };

// Initialize Compat DB safely
export const db = firebase.firestore();
try {
    // db.settings({ experimentalForceLongPolling: true, merge: true });
    db.settings({ merge: true });
} catch (e) {
    // Ignore if already initialized/configured
    console.log("Firestore settings already applied or failed:", e);
}

export const storage = firebase.storage();
export default firebase;
