// Firebase setup. Values come from .env.local (git-ignored), never from source code.
// Copy .env.example to .env.local and fill it in. With no values, the app runs in local test mode.
// The web config only identifies the project; access is controlled by the Firestore rules.
// Never put a service account key or admin key in this project.
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const FIREBASE_READY = !!(config.apiKey && config.projectId && config.authDomain);
export const app = FIREBASE_READY ? initializeApp(config) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
