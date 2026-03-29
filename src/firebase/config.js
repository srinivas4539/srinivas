// ─────────────────────────────────────────────────────────────
//  Firebase Configuration — ATC Portal
//  Replace the placeholder values below with your own project's
//  values from: https://console.firebase.google.com
//  Project Settings → General → Your apps → SDK setup & config
// ─────────────────────────────────────────────────────────────

import { initializeApp, getApps } from 'firebase/app';
import {
    getAuth,
    connectAuthEmulator,
} from 'firebase/auth';
import {
    getFirestore,
    connectFirestoreEmulator,
} from 'firebase/firestore';
import {
    getStorage,
    connectStorageEmulator,
} from 'firebase/storage';
import {
    getFunctions,
    connectFunctionsEmulator,
} from 'firebase/functions';

// ─── Your Firebase project config ───
const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-api-key',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'demo-project.firebaseapp.com',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-project',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'demo-project.appspot.com',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000:web:000',
};

// Singleton: avoid double-init in dev with HMR
const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app, 'asia-south1'); // Mumbai region

// ─── Local Emulator Suite ───────────────────────────────────
// Run `firebase emulators:start` to use these locally.
// The VITE_USE_EMULATORS flag enables emulator connections.
if (import.meta.env.VITE_USE_EMULATORS === 'true' ||
    (!import.meta.env.VITE_FIREBASE_API_KEY)) {
    try {
        connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
        connectFirestoreEmulator(db, '127.0.0.1', 8080);
        connectStorageEmulator(storage, '127.0.0.1', 9199);
        connectFunctionsEmulator(functions, '127.0.0.1', 5001);
        console.info('[ATC Portal] 🔥 Using Firebase Emulator Suite');
    } catch { /* already connected */ }
}

export default app;
